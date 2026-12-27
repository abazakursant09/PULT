"""Opt-in, shop-bound XLSX preview. No writes or CSV import confirmation."""
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile

from config import settings
from models.user import User
from rate_limit import _SlidingWindow
from tasks.native_finance.report_preview import (
    MAX_BYTES, MAX_FILES, MAX_TOTAL_BYTES, BindingError, build_report_preview, is_canonical_store_id,
)
from tasks.native_finance.xlsx import ReportError
from tasks.native_finance.native_intake import IntakePeriodError, IntakeReviewError, ReviewedRegistryUnavailable
from tasks.native_finance.provenance import ProvenanceError
from tasks.native_finance.owner_plan import attach_plan

_LIMIT = _SlidingWindow()
_REQUEST_LIMIT = MAX_TOTAL_BYTES + 128 * 1024
_SHOP_GUIDANCE = {
    "wildberries": "Нужен ID магазина Wildberries, не ID кабинета и не название магазина.",
    "ozon": "Нужен ID магазина Ozon, не ID продавца, Client ID или номер договора.",
    "yandex": "Нужен ID магазина Яндекс Маркета, не ID кабинета.",
}
_PATH = "/native-finance/stores/{store_id}/preview"


def _binding_hint(market: str) -> str:
    return (
        f"{_SHOP_GUIDANCE[market]} Обратитесь в поддержку для проверки и настройки ID. "
        "Загрузка отчёта не привязывает магазин."
    )


def _binding_refusal(status: int, reason: str, detail: str, review=None) -> JSONResponse:
    return JSONResponse({"detail": detail, "reason": reason, **({"documentReview":review} if review else {})}, status_code=status,
                        headers={"Cache-Control": "no-store"})


def _report_binding_detail(exc,market,strict):
    confirm = (" Если ID не отображается в этой форме, отдельно подтвердите источник именно этого XLSX "
               "и ID магазина в кабинете. До проверенной привязки суммы не рассчитываем."
               if strict and exc.reason=="report_store_id_missing" else "")
    return f"{exc} {_SHOP_GUIDANCE[market]}{confirm}"


def build_preview_router(*, get_db, get_current_user, owned_active_store,
                         preview_builder=build_report_preview, intake_builder=None) -> APIRouter:
    """Use the application's existing authentication and owned-store authority."""
    router = APIRouter()

    @router.get(_PATH)
    async def availability(store_id: str, response: Response, db: AsyncSession = Depends(get_db),
                           user: User = Depends(get_current_user)):
        response.headers["Cache-Control"] = "no-store"
        if not settings.native_finance_preview_enabled:
            return {"enabled": False, "needsBinding": False}
        store, _ = await owned_active_store(db, user, store_id)
        if store.marketplace not in _SHOP_GUIDANCE:
            return {"enabled": False, "needsBinding": False}
        if not is_canonical_store_id(store.external_store_id):
            return {"enabled": True, "needsBinding": True, "bindingHint": _binding_hint(store.marketplace)}
        return {"enabled": True, "needsBinding": False, **({"intakeRequired": True} if intake_builder else {})}


    @router.post(_PATH)
    async def preview(store_id: str, request: Request, response: Response, db: AsyncSession = Depends(get_db),
                      user: User = Depends(get_current_user)):
        if not settings.native_finance_preview_enabled:
            raise HTTPException(404, "Предпросмотр недоступен.")
        store, _ = await owned_active_store(db, user, store_id)
        market, external_id = store.marketplace, store.external_store_id
        if market not in _SHOP_GUIDANCE:
            raise HTTPException(404, "Предпросмотр недоступен.")
        if not is_canonical_store_id(external_id):
            return _binding_refusal(409, "store_id_not_configured", _binding_hint(market))
        await _LIMIT.hit(str(user.id), limit=5, window_s=60)
        content_length = request.headers.get("content-length", "")
        if not content_length.isascii() or not content_length.isdecimal() or len(content_length) > 10:
            raise HTTPException(411, "Не удалось определить размер загрузки.")
        if not 0 < int(content_length) <= _REQUEST_LIMIT:
            raise HTTPException(413, "Суммарный размер XLSX превышает 20 МБ.")
        if not request.headers.get("content-type", "").casefold().startswith("multipart/form-data;"):
            raise HTTPException(415, "Выберите исходные файлы XLSX.")
        async with request.form(max_files=MAX_FILES, max_fields=0) as form:
            files = form.getlist("files")
            if not files or len(files) != len(form.multi_items()):
                raise HTTPException(422, "Добавьте исходные XLSX для выбранного магазина.")
            raw_books, total = [], 0
            for file in files:
                if not isinstance(file, UploadFile) or not (file.filename or "").casefold().endswith(".xlsx"):
                    raise HTTPException(415, "Предпросмотр принимает только XLSX.")
                if file.size is None or file.size > MAX_BYTES or total + file.size > MAX_TOTAL_BYTES:
                    raise HTTPException(413, "Превышен размер файла или комплекта XLSX.")
                raw = await file.read(MAX_BYTES + 1)
                if not raw or len(raw) != file.size or not raw.startswith(b"PK\x03\x04"):
                    raise HTTPException(422, "Не удалось прочитать исходный XLSX.")
                total += len(raw)
                raw_books.append(raw)
        try:
            if intake_builder:
                ranges = request.query_params.getlist("periods")
                result = await run_in_threadpool(intake_builder, market, external_id, raw_books,
                                                 ranges[0] if len(ranges)==1 else None)
            else:
                result = await run_in_threadpool(preview_builder, market, external_id, raw_books)
        except ReviewedRegistryUnavailable:
            return _binding_refusal(503, "reviewed_registry_unavailable",
                                    "Подтверждения выгрузок временно недоступны. Суммы не рассчитаны.")
        except IntakeReviewError as exc:
            if isinstance(exc.cause,BindingError):
                detail=_report_binding_detail(exc.cause,market,True)
            elif isinstance(exc.cause,(IntakePeriodError,ProvenanceError)):
                detail=str(exc)
            else:
                detail="Комплект XLSX на HOLD. Проверьте документы, указанные ниже."
            return _binding_refusal(422, exc.reason, detail, exc.document_review)
        except BindingError as exc:
            return _binding_refusal(422, exc.reason, _report_binding_detail(exc,market,bool(intake_builder)))
        except (IntakePeriodError,ProvenanceError) as exc:
            return _binding_refusal(422, exc.reason, str(exc))
        except ReportError:
            raise HTTPException(422, "Комплект XLSX не подтверждён. Проверьте площадку, ID магазина и отчётный период.") from None
        if intake_builder and settings.native_finance_supply_path:
            await attach_plan(result, raw_books, store_id, market, external_id,
                              settings.native_finance_supply_path, settings.native_finance_reviewed_exports_path,
                              lambda key: owned_active_store(db, user, key))
        response.headers["Cache-Control"] = "no-store"
        return result

    return router
