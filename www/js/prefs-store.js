const prefix = 'livenotepad.'
const canonical = "livenotepad."
const nativeKey = key => canonical + key.slice(prefix.length)
let status = {backend:'localStorage',error:null}

export function getStatus() { return {...status} }

function failure(backend, error) {
  return {backend,error:String(error?.message ?? error)}
}

export async function hydrate({local,native}) {
  if (!native) return {backend:local?'localStorage':'memory',error:null}
  try {
    const entries = Object.entries(await native.load()).filter(([key]) => key.startsWith(canonical))
    if (entries.length) {
      for (const [key,value] of entries) local.setItem(prefix + key.slice(canonical.length),value)
    } else {
      for (let i=0;i<local.length;i++) {
        const key = local.key(i)
        if (key?.startsWith(prefix)) await native.set({key:nativeKey(key),value:local.getItem(key)})
      }
    }
    return {backend:'native',error:null}
  } catch (error) {
    return failure(local?'localStorage':'memory',error)
  }
}

function buffered(local,onError) {
  const data = new Map()
  function write(action) {
    if (!local) return
    try { action(local) } catch (error) {
      local = null
      onError(error)
    }
  }
  write(store => {
    for (let i=0;i<store.length;i++) {
      const key = store.key(i)
      data.set(key,store.getItem(key))
    }
  })
  return {
    get length(){ return data.size },
    key:i => [...data.keys()][i] ?? null,
    getItem:key => data.get(String(key)) ?? null,
    setItem(key,value) {
      data.set(key,value)
      write(store => store.setItem(key,value))
    },
    removeItem(key) {
      data.delete(key)
      write(store => store.removeItem(key))
    },
    clear() {
      data.clear()
      write(store => store.clear())
    }
  }
}

export function installMirror({local,native,onStatus=()=>{}}) {
  let pending=Promise.resolve()
  function sync(method,key,value) {
    pending=pending.then(()=>writeNative(method,key,value))
    return pending
  }
  async function writeNative(method,key,value) {
    if (!native || (key !== undefined && !key.startsWith(prefix))) return
    try {
      if (method === 'clear') await native.clear()
      else if (method === 'remove') await native.remove({key:nativeKey(key)})
      else await native.set({key:nativeKey(key),value})
      onStatus({backend:'native',error:null})
    } catch (error) { onStatus(failure('native',error)) }
  }
  const storage = {
    get length(){ return local.length },
    key:i => local.key(i),
    getItem:key => local.getItem(key),
    setItem(key,value) {
      key = String(key)
      value = String(value)
      local.setItem(key,value)
      return sync('set',key,value)
    },
    removeItem(key) {
      key = String(key)
      local.removeItem(key)
      return sync('remove',key)
    },
    clear() {
      local.clear()
      return sync('clear')
    }
  }
  return new Proxy(storage,{
    get:(obj,key) => key in obj ? obj[key] : obj.getItem(key) ?? undefined,
    set(obj,key,value) { obj.setItem(key,value); return true },
    deleteProperty(obj,key) { obj.removeItem(key); return true }
  })
}

export async function initPrefs(host=globalThis) {
  const native = host.Capacitor?.Plugins?.NotebookPrefs
  let raw,localError
  try {
    raw = host.localStorage
    if (!native && raw && raw.length >= 0) {
      status = {backend:'localStorage',error:null}
      return getStatus()
    }
  } catch (error) { localError = error }
  function failed(error) {
    localError = error
    status = failure(native?'native':'memory',error)
  }
  const local = buffered(raw,failed)
  status = await hydrate({local,native})
  if (!raw || localError) {
    if (status.backend !== 'native') status.backend = 'memory'
    if (localError && !status.error) status.error = String(localError.message)
  }
  const mirror = installMirror({local,native,onStatus:next => { status = next }})
  Object.defineProperty(host,'localStorage',{configurable:true,value:mirror})
  return getStatus()
}
