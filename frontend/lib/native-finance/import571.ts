import {open509} from './local509'

// Use the bridge immediately after its GET, before allowing edits or another GET.
// For absent keys create570 sends expected=0. Never refresh and retry a conflict.
export async function import571(scopes:string[],save:(entry:[string,string])=>Promise<any>,known:Set<string>) {
  const counts={imported:0,skipped:0,failed:0}
  if (!scopes.length) return counts
  let entries:[string,string][]
  try {
    const local=open509(scopes)
    try { entries=Object.entries(await local.read()) }
    finally { local.close() }
  } catch {
    // The local snapshot failed as a whole; no individual values can be trusted.
    return {...counts,failed:1}
  }
  for (const entry of entries) {
    const [key]=entry
    if (known.has(key)) {
      counts.skipped++
      continue
    }
    try {
      await save(entry)
      known.add(key)
      counts.imported++
    } catch (error) {
      const status=(error as {status?:number}|null)?.status
      if (status===409) counts.skipped++
      else if (status===401 || status===403) {
        counts.failed=entries.length-counts.imported-counts.skipped
        break
      } else counts.failed++
    }
  }
  return counts
}
