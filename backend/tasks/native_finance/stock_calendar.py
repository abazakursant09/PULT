"""Only admit verified dated terms bound to a reviewed supply row."""
from .owner_plan import require


def project(row):
    try:
        x=row['calendar']
        require(x['verified'] is True and x['asOf']==row['asOf'] and x['sku']==row['sku']
                and x['unit']==row['unit'] and x['prepaid'] is True,'scope')
        def num(v,lo=0,hi=10**8):
            require(type(v) is int and lo<=v<=hi,'range')
            return v
        terms={k:num(x[k],0,365) for k in ('production','shipping','intake')}
        terms.update(eta=num(x['eta'],1,365) if row['incoming'] else None,
                     aged=num(x['aged'],0,row['stock']-row['reserved']),
                     daily=num(x['daily']),ageDays=num(x['ageDays'],1,3650))
        offers={}
        for name in ('sale','move','return'):
            o=x.get(name)
            if o and o.get('verified') is True and o.get('net') is True:
                offers[name]=dict(price=num(o['price']),limit=num(o['limit']),
                                  days=num(o['days'],1,30),fee=num(o['fee']))
        terms['offers']=offers
        if x.get('completeCash') is True and x.get('excludesPlan') is True:
            payments=[]
            for event in x['payments']:
                key=event['id']
                require(type(key) is str and 0<len(key)<=80 and event['confirmed'] is True,'payment')
                payments.append(dict(id=key,day=num(event['day'],1,30),amount=num(event['amount'],-10**10,10**10)))
            terms['payments']=payments
            if 'rolling' in x:
                try:
                    p=x['rolling']
                    require(all(p[k] is True for k in ('verified','weeklyLimit','complete90','incrementalOnly'))
                            and p['asOf']==row['asOf'],'coverage')
                    extra=[]
                    for e in p['later']:
                        require(e['confirmed'] is True and type(e['id']) is str and 0<len(e['id'])<=80,'later')
                        extra.append(dict(id=e['id'],day=num(e['day'],31,90),amount=num(e['amount'],-10**10,10**10)))
                    moves=[]
                    for m in p['moves']:
                        if m.get('approved') is not True or m.get('free') is not True:
                            continue
                        event=next(e for e in payments+extra if e['id']==m['id'] and e['amount']<0)
                        moves.append(dict(id=m['id'],until=num(m['until'],event['day']+1,90)))
                    loan=p['loan']
                    require(loan['verified'] is True and loan['allIn'] is True,'loan')
                    terms['rolling']=dict(lag=num(p['lag'],1,90),later=extra,moves=moves,
                        loan=dict(principal=num(loan['principal'],1,10**10),
                                  fee=num(loan['fee']),due=num(loan['due'],2,90)))
                except (KeyError,AttributeError,TypeError,ValueError,StopIteration):
                    pass
        return terms
    except (KeyError,AttributeError,TypeError,ValueError):
        return None
