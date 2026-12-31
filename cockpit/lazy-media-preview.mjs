// A shared observer serves V1 galleries and V2 calendar/list thumbnails.
export const MEDIA_PREVIEW_PLACEHOLDER = new URL('./media-preview-placeholder.svg',import.meta.url).href;
export function observeLazyMediaPreviews({root,load,observerFactory,mutationFactory}) {
  const win=root.defaultView || root.ownerDocument?.defaultView || globalThis;
  let observed=new WeakMap();
  const visible=new WeakSet(), failures=new Set(), queue=[], jobs=new Map();
  let active=0, stopped=false;
  const selector='img[data-lazy-media-id]';
  const keyFor=image=>`${image.dataset.lazyMediaId}:${image.dataset.lazyMediaRevision || ''}`;
  // A fast scroll can move a whole month past the viewport while three
  // previews are pending. Recheck demand at dispatch, not just at enqueue.
  function pump() {
    while(!stopped && active<3 && queue.length) {
      const job=queue.shift();
      const needed=[...job.images].some(image=>image.isConnected && visible.has(image) && job.key===keyFor(image));
      if(!needed){jobs.delete(job.key);continue;}
      active++;
      Promise.resolve().then(()=>load(job.id,job.revision)).then(url=>{
        if(stopped || !url)return;
        for(const image of job.images) {
          if(!image.isConnected || job.key!==keyFor(image))continue;
          untrack(image);
          image.src=url;
          image.removeAttribute('data-lazy-media-id');
          image.removeAttribute('data-lazy-media-revision');
        }
      }).catch(()=>{if(!stopped)failures.add(job.key);})
        .finally(()=>{jobs.delete(job.key);active--;pump();});
    }
  }
  function mark(image,inRange) {
    if(!inRange){visible.delete(image);return;}
    if(stopped || !image.isConnected || !image.dataset.lazyMediaId)return;
    visible.add(image);
    const key=keyFor(image);
    if(failures.has(key))return;
    const current=jobs.get(key);
    if(current){current.images.add(image);return;}
    const job={images:new Set([image]),key,id:image.dataset.lazyMediaId,revision:image.dataset.lazyMediaRevision || ''};
    jobs.set(key,job);
    queue.push(job);
  }
  const createObserver=observerFactory || (callback=>win.IntersectionObserver ? new win.IntersectionObserver(callback,{rootMargin:'100px'}) : null);
  const intersection=createObserver(entries=>{
    if(stopped)return;
    for(const {target,isIntersecting} of entries) {
      if(observed.get(target)===keyFor(target))mark(target,isIntersecting);
    }
    pump();
  });
  function untrack(image) {
    intersection?.unobserve(image);
    visible.delete(image);
    jobs.get(observed.get(image))?.images.delete(image);
    observed.delete(image);
  }
  function track(image) {
    if(!image.isConnected || !image.matches(selector)){untrack(image);return;}
    const key=keyFor(image);
    if(intersection) {
      if(observed.get(image)===key)return;
      untrack(image);
      observed.set(image,key);
      intersection.observe(image);
    } else {
      const rect=image.getBoundingClientRect();
      const near=image.getClientRects().length>0 && rect.bottom>=-100 && rect.top<=win.innerHeight+100
        && rect.right>=-100 && rect.left<=win.innerWidth+100;
      if(near && visible.has(image) && observed.get(image)===key)return;
      observed.set(image,key);
      mark(image,near);
    }
  }
  function visit(node,action) {
    if(node.matches?.(selector))action(node);
    node.querySelectorAll?.(selector).forEach(action);
  }
  function scan() {
    if(stopped)return;
    visit(root,track);
    pump();
  }
  // Do not scan the entire authenticated workspace for every statistics update.
  function changes(records) {
    if(stopped)return;
    if(!records || !intersection){scan();return;}
    for(const record of records) {
      if(record.type==='attributes'){track(record.target);continue;}
      for(const node of record.removedNodes)if(!node.isConnected)visit(node,untrack);
      for(const node of record.addedNodes)if(node.isConnected)visit(node,track);
    }
  }
  const createMutation=mutationFactory || (callback=>win.MutationObserver ? new win.MutationObserver(callback) : null);
  const mutation=createMutation(changes);
  mutation?.observe(root.documentElement || root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-lazy-media-id','data-lazy-media-revision']});
  if(!intersection) {win.addEventListener?.('scroll',scan,{passive:true,capture:true});win.addEventListener?.('resize',scan);}
  const retry=()=>{if(stopped)return;failures.clear();observed=new WeakMap();scan();};
  win.addEventListener?.('online',retry);
  scan();
  return ()=>{
    stopped=true;intersection?.disconnect();mutation?.disconnect();queue.length=0;jobs.clear();failures.clear();
    win.removeEventListener?.('scroll',scan,true);win.removeEventListener?.('resize',scan);win.removeEventListener?.('online',retry);
  };
}
