from tasks.native_finance.complaints223 import complaints


A = dict(order="01", cause="брак", complaint="брак")
B = dict(order="1", cause="размер", complaint="цвет")


def test_distinct_orders_and_exact_categories():
    message = complaints([A, B, A.copy()])
    assert "1 из 2" in message and "Несовпадений: 1" in message
    assert message == complaints([B, A])


def test_insufficient_or_unlinked_evidence():
    assert complaints(None) == complaints([]) == ""
    assert complaints([None, A, A, dict(B, order=" ")]) == ""
    assert complaints([A, dict(B, cause=None), dict(B, complaint=None)]) == ""
    assert complaints([A, dict(B, complaint=" "), dict(B, cause=123)]) == ""


def test_conflicting_order_excluded_even_with_partial_duplicate():
    third = dict(A, order="3")
    for conflict in (dict(A, cause="цвет"), dict(A, complaint="размер"),
                     dict(A, cause=None, complaint="цвет")):
        assert complaints([A, B, conflict]) == ""
        assert complaints([conflict, B, A, third]) == complaints([B, third])


def test_no_keyword_inference_or_raw_text_in_message():
    text = "покупатель указал брак"
    message = complaints([dict(A, complaint=text), B])
    assert "0 из 2" in message and text not in message
