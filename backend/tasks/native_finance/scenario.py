"""One-week planning inputs from a reviewed, store-bound synthetic trial."""
from datetime import date
from statistics import median
from .owner_plan import forecast, require


def calibrate(weeks, cutoff):
    base = forecast(weeks, cutoff)
    values = base['history']
    require(len(values) >= 9, 'history')
    errors = [values[i]-median(values[i-3:i]) for i in range(3, len(values))]
    # Each candidate bias uses only errors available before that week.
    adjusted = [errors[i]-median(errors[i-3:i]) for i in range(3,len(errors))]
    raw = errors[3:]
    use = sum(map(abs, adjusted)) < sum(map(abs, raw))
    shift = median(errors[-3:]) if use else 0
    residual = adjusted if use else raw
    return dict(raw=base['expected'], shift=shift, demand=max(0,base['expected']+shift),
                spread=max(map(abs,raw+residual)), runs=len(raw),
                baselineError=sum(map(abs,raw)), correctedError=sum(map(abs,adjusted)))


def trial(source, sku, unit, period):
    def n(obj, key, low=0):
        v=obj[key]
        require(type(v) is int and low <= v <= 10**8, key)
        return v
    def checked(obj):
        require(obj['verified'] is True and obj['matched'] is True and
                obj['mature'] is True and obj['equalExposure'] is True, 'trial')
    try:
        require(source['verified'] is True and source['sku']==sku and source['unit']==unit
                and source['period']==period and source['stockDate']==period.split('/')[1], 'scope')
        result=calibrate(source['weeks'],date.fromisoformat(source['stockDate']))
        stock=n(source,'available')-n(source,'reserved')
        require(stock>=0 and source['netOfFee'] is True, 'stock')
        p=source['price']
        checked(p)
        low, high=n(p,'base',1),n(p,'test',1)
        require(high>low and p['unchangedAds'] is True and p['noStockout'] is True,'price')
        result.update(stock=stock,base=low,test=high,control=n(p,'control',1),treated=n(p,'treated',1),
                      forward=n(source,'forward'),reverse=n(source,'reverse'),
                      fixed=n(source,'weeklySpend'))
        original=n(p,'orders',1)
        require(original>=result['control'] and p['linked'] is True,'control')
        result['baseRate']=((original-result['control'])*10000+original//2)//original
        require(result['baseRate']<10000,'control')
        cohorts=source['returns']
        require(3<=len(cohorts)<=52 and len({c['id'] for c in cohorts})==len(cohorts),'returns')
        rates=[]
        for c in cohorts:
            require(c['complete'] is True and c['linked'] is True and c['id'] and
                    c['price']==high and date.fromisoformat(c['closed'])<=date.fromisoformat(source['stockDate']),'links')
            sales=n(c,'orders',1)
            back=n(c,'returned')
            require(back<sales,'returns')
            rates.append((back*10000+sales//2)//sales)
        require(max(rates)<10000,'rate')
        result['rates']=[min(rates),int(median(rates)),max(rates)]
    except (KeyError,ValueError,TypeError,IndexError,OverflowError):
        return None
    try:
        a=source['ads']
        checked(a)
        require(a['price']==low and a['noStockout'] is True and a['linked'] is True,'ads')
        control,exposed,attributed=n(a,'control'),n(a,'exposed'),n(a,'attributed')
        require(attributed<=exposed,'attribution')
        result['ads']=dict(control=control,exposed=exposed,attributed=attributed,
                           spend=n(a,'spend',1),extraCosts=n(a,'exposedCosts')-n(a,'controlCosts'))
    except (KeyError,ValueError,TypeError,IndexError):
        pass
    return result
