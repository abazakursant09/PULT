import { gate88 } from './gate88'

if (gate88([],1n) || gate88([5n],1n) || gate88([5n,5n],0n))
  throw Error('Need two validation periods and a real correction')
if (!gate88([6n,8n],5n) || !gate88([-6n,-8n],-5n) || gate88([-6n,-8n],5n))
  throw Error('Errors are actual minus base')
if (gate88([2n,2n],4n) || gate88([0n,0n,5n,5n,5n],9n))
  throw Error('Require strictly lower MAE')
if (gate88([-9n,10n,10n,10n],3n))
  throw Error('A worse maximum error outweighs a better mean')
if (gate88([20n,20n,20n,-1n],4n) || gate88([20n,20n,-1n,20n],4n))
  throw Error('Neither of the latest two periods may regress')
if (gate88([2n,2n,2n,50n],4n))
  throw Error('One improvement is not repeatable evidence')
const large = 10n ** 30n
const errors = [large,large,large]
if (!gate88(errors,1n) || errors.some(e => e !== large))
  throw Error('One kopeck improvement must survive without mutating the sample')
