"""Reviewed one-week procurement inputs, independently of historical P&L."""
from datetime import date
from .scenario import calibrate
from .owner_plan import require


def project(row, sku, unit, period):
    def number(key, minimum=0):
        v=row[key]
        require(type(v) is int and minimum<=v<=10**7,key)
        return v
    try:
        require(row['verified'] is True and row['sku']==sku and row['unit']==unit
                and row['asOf']==period.split('/')[1] and row['period']==period
                and row['complete'] is True and row['arrivesBeforeWindow'] is True,'scope')
        weeks=row['weeks']
        f=calibrate(weeks,date.fromisoformat(row['asOf']))
        codes=row['supplierSku']
        require(type(codes) is str and 0<len(codes)<=80 and codes.strip()==codes,'supplier')
        result={key:number(key) for key in ('stock','reserved','incoming','limit','fixed','netUnit','revenue')}
        require(result['stock']>=result['reserved'],'reserve')
        result.update(pack=number('pack',1),minimum=number('minimum',1),supplierSku=codes,
                      demand=f['demand'],series=[w['units'] for w in weeks],asOf=row['asOf'])
    except (ValueError,TypeError,KeyError,IndexError,OverflowError,AttributeError):
        return None
    try:
        test=row['substitution']
        require(test['verified'] is True and test['matched'] is True and test['inStock'] is True
                and test['sameTerms'] is True and test['peer']!=sku and type(test['peer']) is str,'pair')
        counts=[test[k] for k in ('ownBefore','ownAfter','peerBefore','peerAfter')]
        require(all(type(v) is int and 0<=v<=10**6 for v in counts),'counts')
        a,b,c,d=counts
        if b>a and d<c:
            result['peer']=test['peer']
            result['overlap']=min(b-a,c-d)
    except (KeyError,TypeError,ValueError):
        pass
    if 'calendar' in row:
        from .stock_calendar import project as calendar
        result['calendar']=calendar(row)
    return result
