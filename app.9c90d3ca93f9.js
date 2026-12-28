/* V3.1 hardware controller. Actions: {key, kind, source}; visual state is separate.
   Mounting twice cleans up old handlers; destroy clears every timer and press. */
(function(global){
 'use strict';const mounts=new WeakMap();
 global.mountHighSwagShell=function(root,onAction){
  if(!root?.classList.contains('hs4s'))throw new TypeError('Expected .hs4s');
  mounts.get(root)?.();
  const timing={homeDoubleWindow:240,homeHold:650,powerHold:900,volumeRepeatDelay:400,volumeRepeatInterval:90,...global.HS_MOTION};
  const off=[],active=new Map();let homeTimer=0,suppressClickUntil=0,destroyed=false;
  const emit=(key,kind,source)=>{if(destroyed)return;const detail={key,kind,source};root.dispatchEvent(new CustomEvent('hs4s:action',{bubbles:true,detail}));onAction?.(key,detail);};
  const listen=(el,type,fn,opt)=>{el.addEventListener(type,fn,opt);off.push(()=>el.removeEventListener(type,fn,opt));};
  const editable=node=>{
   const el=node?.nodeType===1?node:node?.parentElement;if(!el)return false;
   const field=el.closest('input,textarea,[contenteditable]');if(!field)return false;
   if(field.tagName==='TEXTAREA')return true;
   if(field.tagName==='INPUT')return !['checkbox','radio','range','button','submit','reset','file','color','image','hidden'].includes(field.type);
   return field.getAttribute('contenteditable')!=='false';
  };
  const clearPhoneSelection=()=>{
   const selection=global.getSelection?.();if(!selection||selection.isCollapsed)return;
   if(root.contains(selection.anchorNode)&&root.contains(selection.focusNode)&&!editable(selection.anchorNode)&&!editable(selection.focusNode))selection.removeAllRanges();
  };
  const guardSelection=e=>{if(!editable(e.target)){e.preventDefault();clearPhoneSelection();}};
  for(const type of ['selectstart','contextmenu','dragstart'])listen(root,type,guardSelection);
  listen(root,'pointerdown',e=>{if(!editable(e.target))clearPhoneSelection();});
  listen(root.ownerDocument,'selectionchange',clearPhoneSelection);
  const clearHome=()=>{clearTimeout(homeTimer);homeTimer=0;};
  const tap=(key,source)=>{
   if(key==='home'){
    if(homeTimer){clearHome();emit(key,'double',source);}
    else {homeTimer=setTimeout(()=>{homeTimer=0;emit(key,'tap',source);},timing.homeDoubleWindow);}
   }else {clearHome();emit(key,key==='up'||key==='down'?'step':'tap',source);}
  };
  const visual=(key,on)=>{root.classList.toggle('is-'+key+'-down',on);root.dispatchEvent(new CustomEvent('hs4s:feedback',{detail:{key,pressed:on}}));};
  const stop=(key,cancel=false)=>{
   const p=active.get(key);if(!p)return;
   clearTimeout(p.timer);clearTimeout(p.repeat);active.delete(key);visual(key,false);suppressClickUntil=performance.now()+100;
   if(!cancel&&!p.long&&key!=='up'&&key!=='down'){
    if(key==='home'&&p.secondHome)emit(key,'double',p.source);else tap(key,p.source);
   }
  };
  const clear=()=>{[...active.keys()].forEach(k=>stop(k,true));clearHome();};
  const begin=(key,source,id,button)=>{
   if(active.has(key))return;
   [...active.keys()].forEach(k=>stop(k,true));
   const secondHome=key==='home'&&Boolean(homeTimer);
   clearHome();
   const p={source,id,button,secondHome,long:false,timer:0,repeat:0};active.set(key,p);visual(key,true);
   if(key==='up'||key==='down'){
    emit(key,'step',source);
    const tick=()=>{if(!active.has(key))return;emit(key,'repeat',source);p.repeat=setTimeout(tick,timing.volumeRepeatInterval);};
    p.repeat=setTimeout(tick,timing.volumeRepeatDelay);
   }else if(key==='home'||key==='power'){
    p.timer=setTimeout(()=>{if(!active.has(key))return;p.long=true;clearHome();emit(key,'hold',source);},key==='home'?timing.homeHold:timing.powerHold);
   }
  };
  for(const button of root.querySelectorAll('[data-hs4s-key]')){
   const key=button.dataset.hs4sKey,nativeSwitch=button.tagName==='INPUT'&&button.type==='checkbox';
   listen(button,'pointerdown',e=>{if(e.button!==0||button.disabled)return;begin(key,e.pointerType||'pointer',e.pointerId,button);});
   listen(button,'pointerleave',()=>stop(key,true));
   listen(button,'pointercancel',()=>stop(key,true));
   listen(button,'lostpointercapture',e=>{if(active.get(key)?.id===e.pointerId)stop(key,true);});
   listen(button,'keydown',e=>{if(button.disabled||![' ','Enter'].includes(e.key))return;if(!nativeSwitch)e.preventDefault();if(!e.repeat)begin(key,'keyboard',null,button);});
   listen(button,'keyup',e=>{if(![' ','Enter'].includes(e.key))return;if(!nativeSwitch)e.preventDefault();stop(key);});
   listen(button,'blur',()=>stop(key,true));
   listen(button,'click',e=>{if(button.disabled||e.detail!==0||performance.now()<suppressClickUntil)return;tap(key,'assistive');});
  }
  const outside=(p,e)=>{if(!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return false;const r=p.button.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;};
  /* Touch has implicit capture: leaving a target does not always emit pointerleave. */
  listen(root.ownerDocument,'pointermove',e=>{for(const [k,p]of active)if(p.id===e.pointerId&&outside(p,e))stop(k,true);});
  listen(root.ownerDocument,'pointerup',e=>{for(const [k,p] of active)if(p.id===e.pointerId)stop(k,outside(p,e));});
  listen(root.ownerDocument,'pointercancel',clear);
  listen(root.ownerDocument,'visibilitychange',()=>{if(root.ownerDocument.hidden)clear();});
  listen(global,'blur',clear);
  listen(global,'pagehide',clear);
  const layoutTargets=()=>{const height=root.getBoundingClientRect().height,size=Math.min(44,height*.071);for(const [key,fraction]of [['mute',.173],['up',.261],['down',.339]]){const b=root.querySelector('[data-hs4s-key='+key+']');b.style.top=(height*fraction-size/2)+'px';b.style.height=size+'px';b.style.marginTop='0';}};
  layoutTargets();listen(global,'resize',()=>{clear();layoutTargets();});
  const destroy=()=>{clear();destroyed=true;off.splice(0).forEach(fn=>fn());mounts.delete(root);};
  mounts.set(root,destroy);return destroy;
 };
})(window);


window.HS_STAGE_ASSETS={"phoneSounds":{"lock":{"format":"s16le","sampleRate":44100,"channels":1,"frames":17600,"pcm":"AAD4/wAABAADAPr/9v8GAAAACQAAAA4AAAABAPr/+P8GAPP/9v/1/wIAAQAAAPb/9v8FABEA8//6//v/AgD4//r/9v/t/wIA8f/4//H/BgD///j/+//+/wkACQAHAPr/EwD2/w4ACQAJAAkABQAFAAYA/f////7/AAAHAAEADAAOAAQABgAGAPr/AgAIAAQABwD3//j/CQACAPP/CwD7/wIACgAEABcACgD//wAAAAAAABMADAAOABIAEAAJAA4AAwADABAACQAOABgAEAAbABQAFAAPAAgADQAaAA0ABwANAAwACAAQABAAHgAbAAgADAAOAAMABwACABYADwD5/wUABQAgABAABgAPAAkACQAXABQAEgADAAoADAAVABAAIwAQAAwAEAAaABAAFgAMABYAFAAPAA0AFQAMAA4AHQAgABUADwAeABcAGwANAA0AIwAQABQAFAALAA4AFQAWAAIADAACAAIACwAMAB4ABwARAAcACQAMABQACQAMAA4A/P/i/77/k/9c/w7/5v7h/vr+H/9Y/27/dP94/33/f/+O/6f/zf/s/wkAGAAwAE4AVABlAGkAeQB7AIEAbQBjAFcARAA1ADwAMgA8AD4ALgAdAPr/6v/I/7z/p/+1/8H/u/+y/7L/pP+v/6H/tv+6/9D/3v/z//b/AADz//////8PACUAHwAPAAcADgD9/xUAAQAGAAYADwAUABQAAgD7/wEAAAD5//T/7P/o//j/8f/b/9z/2P/O/9H/0f/g/+L/3f/b/+r/4v/d/9r/7P/0//j/AAAQAAEA/f8KAAcAAgD4/wYADAAPAA4ACQD8/wAABQD8/wAAAAD9//r/AADt//D/8//k//j/6//s//H/8f8AAPz/9f8HAAkAAgAAAP3/AgAIAAAA+/8CAA4ACQADAAAA/f/x//T/9v/v//H/+f/4/+z/8//+/wAA8f/4//T/9v/9//L/6/8CAAcA/f/8/+//AgD4//P/AAADAAIABAAGAOz//f8AAP3/AgDz/w0ACAADAAAA8//4//z/BgACAPH/+v/3//b/9v/8/wAA9v/v//v/+P/z//H/9v/s//3/9f/6//3//f8KAPr/AQADAPz/+v8DAAsA/v/9//v/AgDz/+v/8//1//L/8/8CAPr/CAD4//z/CAAAAPv/AQD2//H/+v/y//j/+v8AAPn/+P/9//H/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CADs/97/9v8dACcADwAEAAMAAgAAAPv/BQAJAO3/7P/x//3/6f/p//H/CAALABIA/P/z/+b/5//u//P/AAAGABIAIwAeAAAA9v/8/xYAAgD4//j/+//u//L/CAAdAA4AAQD8/+3/3v/n//3/HgArABAAAgDp/9n/zf/W//H/CQAJAAAAAAD1/97/2/8AAAsABADw//b/DgAQAAkA6f/i/wAAEwAPAPb/1f/b//j/GgAeABAA+//r/+D/5P/4/xgAMQAeAPD/3v/t/w8A/f/1//b/9v/8/wQAFwANAPP/3//s/wAABgAMAAIABAAOAAYA6P/S/+f/DQAJAPP/2//o/w0AGAARAPv/6//9/xAACQAAAPH/AAAOAB0AFwAJAAAA8f/2/wAADAAYABcAEQD9//b/4v/P/+L/DgAwACQA/P/n//3/FgAXAP7/4v/i/wAADgALAPv/CQAMABgALwAmAAwA9f/x//P/7f/g//3/GgAuABoA+P/7/wUACwACAP3/CQALAPD/7/8MAB0A/f/4//j/FgAmAAwA6f/S//j/IgArABoA+//m/+v//f8QAB8AHwAQAP3//f8GAAEA8//4/wIAFQAYAPX/8f8CAAkACQAAAA4ACQABAPH/8v/4/w4ACAAeADMAPwAhAP//8f/x/+//+P8OAB0AFQAKAPT/8f8HABYAIQAWAPP/zf/W//b/GwAuABoADAAaABYADgAAAAkAFQAOAAAA8f/z/wwAGQAUAA4AEQAAAPX/CQAdAB0ACAAGAAcADgAJAPz/+/8CABQAFwAdABUAFwD7//H/5//1/wkAFwALAAkAJgArACEAFwATAA4AAQDm//b/GgArACUAEgAQABoACwD4//P/AgAgABgA/v/l/+P/9P8UAC4ANQAhABMABwAAAPb/8/8BAAsAFAAKABIAEAAOAA0AKAA9ADUAGQD9//f/+//9/wgADAANAAIAEAAfAB0ABgD4//v/GAARAA4AEAAaABYAAAABAAYAEwAUAA4ADgAVACUAIwAOAPz/8//s//3/DQAlADEAEgDq/+H/AwAWACUAFgARABQAEwDw/+T/9f8LABcAHgAQAPr/+/8MADMAPAASAPj/8//5/wwADgAQABcAEAALAPf/5//7/w4ACwADAAwAEgASAPj/7P/2/xMAEAAEAAgAEgAdAA4A9//r//j//v8IABQAHQAaABAADgAGAAIA8f/1//j//P/6/+//AwATAA4ABgD7//b//f8GAA0AAgD3//H/7v/1/wEAAAAOACEAHgALAPH/5P/x//v/+P/1/wcAFwAmACIA/f/n//D/BAAEAPr/6v/9/xAAFAAOAAUABQAOAAYA5f/d//r/EgALAOP/2f/u//j/+//n/+//AAACAAsA/v/x//P/8v/6//r/7//n/9n/5f/+/wQA8f/s//3/GQAMAOb/3v/y/wcAEwAIAPH/6//9/w4AFwAQAPH/3v/g//3/AgD4//H/BAAbABoACQDq/+z/AgD8/+z/4P/x//r//f8CAPj/9v/w/+j/8f/8//X/5P/V/+7/CAAhABgA/f/g/+X/+P8CAPv/7f/1/xAADwAAAPb/9v/9//3/9v/f/+z/+v8CAPP/8/8CAAEA7f/j//L/AAAAAPj//v/1/+//7v/9/wIACAACAPH/8f8CAAsA6v/g//H/BgACAAAA9v/9/wwAEgDz/+D/5//4/xAAAQD0/+f/7P/1/wEA/f/x//P/+P/6/+z/5P/i/97/5//w//v/+P/2//3//P/2//L/7P/k/+r/8P/9/+j/1v/n//P/AADz//D/AAAIAAAA5//w//3/+P/1//j/CQACAP3/9v/3/wIA/f/e/9v/8/8ZAAsA3v/P/+P/AAAGAO//3v/e/+z/9f/y/+v/8f/4//j/6f/y/wUABAD0/+f/6P/p//b/DQAaAA0A+P/m/+f/AAAQAA8ABgDz/+z/7P/0/+L/6f/i/+r/8v/8//z/+f/4//f/6f/k/+7/+P/9/wIAAADu/+f/7v/9//b/AgD4//P/4//p//f/BwAAAOr/7v/z//X/+P/1//b//P/9/wAA9P/1/wEABAAEAPD/2v/j/+7/+//4//H/+P/9/wsA/f/p/+L/7P8AAA0AEQASAAgA9f/u//L/8f/w//3/CwD4/+D/2//8/xkAGQAGAOz/4v/g/+v/DQAhACMA+//b/8r/2//9/xEAEAAGAO7/5v/4/wAA8//y/wIADAAFAO7/6v/4/wYAEQADAPT/8f/u/wIAEAAMAAoA+v/z/wQA/f/u/97/4P8AABAAHQALAO3/3v/i/wAAEAAQAAkABwACAP3/8f/t//j/DQAJAP3/8//z//X/BgALAAAAAAACAPj/+P/2//3//f8AAAgADwAQAAIA9v/4/wMA+/8BAAAAAAD4/+7/6f/u//L//f/8/wIA8f/2/+3/+v8EAAYA+P/2//3/DAAQAAgAAQD2//D/9f/6//z/AwD4//X/+P8IAA4A/f/3//3/BAACAPj/+P/2//3/AgAJAA4ABgD4/+z/8//7//v/7//0/wIAAAD0//H/DgAQAAYAAAD7/wQA/P/w/+D/7P/7/wkADAAMAAcA+P/n/+X/8f8OABYA9v/a/+L/AAAJAAcA+v/9/wgABAD4//3/EwAdABIA7f/d/9n/3P/0/xIALQArAAYA6v/j//X/DgAOAP3/8//2//L/7v/x/wgAGQAGAOz/5//4//3/+P/x/+j/8P8JABgADwASAAgADAADAPz/AgALAAUA9f/8/wYACQD///n/9f8EAAkA9P/s/+z/AQAMAAsABQAJABAAAADs//H/BAATAAYA/v8IAA4ADgD2/+f/7//1//b/8P/2/wEACQAEAPj/+v8JAAYA9P/v/+v/9f/4/xIAGgATAPP/5P/2/wkADgAQAAYA8P/t//b/AgAUABAAAwD6//b//f/+//j/8v/4/wQADgD0//j//f8QABcABgD1//r/8P/m/97/8P8NABAAAgD5/wAACQAIAAAA7P/s/wYAFQALAPX/5//8/wUABwAMAAAA+P/9/wIADQAQAA4A+//7//z/BwAIAAIAAQD9//v/9f/3//3/BwAGAAMAAAD8/wgAAQD2//X/BQAPAAkA+/8AAAIA+P/t//T/CAANAAQA+P/z//P/BgAGAAcACQAOAAwABAD4//j//f8BAAYAAgD7//H/+v8MAA4ACwD8//P/5//1//r/8f/u//P/+P/9/wQAAAABAAcAAQD9//L/9//1/wIACQASABAAAAD1//H/+/8WABMABgDt//H/AgAFAA4AAgAIAAgAAAABAPz/+P/9/wkABQDs/+X/4v/x/wAAAAAAAPX/AAAQAAwABAD2//D/+P/1//L/9P/6/wIAEQAOAPv/6v/v/wIAEAAOAPb/6f/w//v//P8DAPj/9v/8/wsAAgD4////AgAHAAkA+//w//X/9v8IAAIA9P/t//r/DAALAAMA9v/u//7//f8AAAAA9v/7//T/9v/2/wAA/v/7//v/BgAAAPv/9/8FAAoABAD4//T/AAALABgACAD1//L/8f/x//3/BQAEAAEA8P/s//b/AgAEAPz/+////wQABwAJAAcA/f/w/+X/7P8CAA0ABAD2//X/9f/+/wYA+//1/wAAAwAFAPz/+v/1//v//f8AAAIACwD4//L/9f/6/wAA8//x//j//f/9/+//5v/1/wsAEwABAPX/6v/n/+z/AwAGAAQA9v/p//P/9P/2//L/9/8JAAsAAgD0//H/9/8EAAcA+v/9/wcADQAJAP3/8P/9//3/BwAGAAEA+P/v//z/AgAAAPv/9v8FAAkACQD+//j/7/8AAAkABgD6//P/AAADAAYAAwD2/wQAEAAJAAEA+P8CAAwA/f/7//3/DgAXAA0ACwAEAP3/9v/1//j/AAAMAAkA/f/2//j//f8AAAcADwAOAPz/7P/s//3/DgAXAA4AAAD4//j/BAANAAYABwD7//z/+//7/wIACQAUAAwAAgABAAkABAADAAcABAABAP3/AgAMAAcABwAEAAgADgAMAP7/9P/z/wAACwAIAAYABAD2//b/+/8AAAcACQAJAAcA+v/v//X/+P/7/wYADAAHAAcAAAACAAAABwAHAAAA8//4//j/CwATABcACQAGAAAABAAFAAYA/f/x//j/+P8AAAAAAAACAAQAAAD9//7//P8EAPX/8f/9/wcAAgAHAAUAFAAQAAIA8//1/wAAAQAAAPb/+v/8/wYABgAEAP7///8CABAADAD9//H/9v8BAAwAAAD0//b/BgAHAAIA+f/y/+//9v8DAAMAAgADAAIAAAD1//v/AQAEAP3//P/1/wAAAQAEAAUAAgAFAA4AEgAQAP//6f/l//j/DgAQAAIA8//2//3/BgD9/wEAAAAAAPX/9P/u//X/BwAWABAACQAEAP3/9f/4/wAABAD///3/AwALAAAA+v/8/wQACwAOAPz/8//q/+z/AQANABAABgD7//X//f8BAAAA/f/8//z/BwAEAP3/AAD9/wQADAAQAAkA+P/1//z/AgAMAAMA+////w4ADQAEAAAA/f8HAAgACQAJAAMA/v/8//r/AAD4//T//f8HAA4ABgAAAAAAAAAAAP3/+P8AAAIACQAOAAQAAAD7/wIAAAD4//b///8JABQACwAMAAYA+P8CAP3//P/9/wwACwAGAAAA/f/9/wIADgALAAUA+v/4//3/AgAAAPr/AgAJAAYA/v/2/wAADAAJAP3/+f/9/wkAEAAUAA4A/f/9/wcACwAMAAEA/P8AAAkADgAAAP3/+v/7/wIABgAAAP3/+////wMA+v/y//f//P8HAAkABgAMAAUA+/8AAAIAAgAAAAsABwD8//b//P8JAAwADgADAAMAAgD6//D/8v8BAAIADgALAPn/7//1//r/AAAEAAkACADx/+7//f8GAA0ACgD+/wAA+v/2//z/AAAHAAAA+v/2/wAABgABAPv/+P/8/wAAAwAFAAMA/P/9/wcABgAAAAAA/P/7//j/+P8EAAIA/f/9//r/+v/6//v/+v/x//b/BwAGAPz/8//6/wUADgAJAAEA+//9/wAA/f8BAAQACQD6//X/BAALAAkA+//2//j//f8EAAMA/P/6//3//f8EAPr/9f/u/+f/+P8AAP3/9v/6/wYACgACAPr/AQAIAAwABAAAAPr/9f/7/wcACQD7/+z/8f8AAAgA+P/x//P//f8AAP3/+v/z//n/AgAJAAcABAD7/wAACQAEAPn/7v/1/wAABgD8//P/+P8GAAkAAQD7//v/9f/4/wAABwD6//H/7v/z/wMABgD9//v/AgAAAP7/+P/7//j/+v/9//v//f8BAAAAAwAGAAQA+//x//j/+v/7//r/9f/z//r/AAABAP7/+//9/wIAAAD9//j//f8CAP3//f/+/wEABgAAAP//+v/7/wAA/P8AAAIA9v/2//j/BQALAAgAAwAAAAAA/f/4/+//8/8AAAkABAABAPv/9v/4//r/AAAFAAMAAgD7//X/9v/6/wAAAAD7/wYACQAEAPr/+P8CAAsABgD7//7/9f/2//H/9v8HABQACwD2//z/CQAFAAAA+P/6//v/+//1//b/BAAJAAQA+v/t/+///P/9//3/9f/1//b/+P8EAP3/9v/v//r/AAAHAP3/+v/9//j/AgD6//v/+v8CAAkA/f/0//P//f8GAPr/+v8AAAEA+//2//b/9v/+/wQAAgAEAPf/9f/9//3/9v/z//T/+P8FAAAA9v/u//D/AwANAAkA/v/z//L/9P/1//b/+/8GAAAAAAD0/+z/+P8CAAQAAAD7//b/AAAGAAsADgALAAIABAABAPr/+//z//v/AgAHAAAA9P/z//3/AgADAPb/7P/5/wIA/f/z//D/+P8AAAUABgACAAEA+//4//j//f/9//3/+//8//v/+P/x//r/AwAHAAMA+f/1//X/AgD9/wAA+P/4//v//P8AAP3/+f/8//v/AAD4//j/+//6/wAABwAJAAMA/f/3//v/BgACAPr/+f8EAAUAAQAAAAEAAgAGAAAA+P/4//b//f8FAAIA+P/y//H/+v/9/wIAAgD9/wAA/P/7//P/+f8CAAQABgD7//n/9v/9/wAAAwAAAPr/+v8EAAYAAQD9/wEABwALAAYA+f/7//3/BgAFAAQAAgD9//3//f8DAAMAAwD7//3/AQD9//3/+v8AAAIABgAAAPv/+P8CAAYAAgD2//j//v8CAAAA9P/2//3/DQAQAAIA/f8AAAAAAgAAAAMACQAIAAIA+P/4////AAACAAwADAAJAAAA9v/9/wAAAgACAAIAAQD8//b//P8CAAgACQACAPr//f8CAAIA+v/x//j/AgAJAAsABAAAAAQAAgABAPj//f/7/wAA+v/6//n/AAAEAAkABAD4//X/+P/8/wMAAgAFAAAAAgABAAQAAAD2//3/AQAEAAEA+v/9/wAAAgABAPv/+v/3//3/AgAHAAMAAgAEAAIA/v8CAPj/+P/9/wcAAAD6//3//v8AAAAAAQD7//3/AQAHAPz/9f/4/wcAEQALAAIA/f8AAAIA///9/wcAAwAAAPr//f/9/wQABAADAAAA+/8AAP3/AAABAAEAAQD9/wAABwADAAAAAAD9/wIA/v/1//j/AgAKAAsAAAD6//j/AQD9//7/AgAHAAQAAgAAAPr/+//+/wIABgABAAEAAAD9/wAAAQAEAAEA/v/9//T/8f8AAAwACwACAPj/+P/9/wIABAAAAPv/+v/9//3/AAAAAP7//f8FAAYABAACAPz/9f/x//j/BwAJAAEA/f/2//r/+//2//b/+v/4/wAABAAAAPj/+v/6/wAA+/8CAP3//P/9////BQACAPj//P/9//z/AAD7//z/+v/4//j/AAAJAAAA9v/2//z/CAAJAAQAAAD4//3/AAD8//3/BAAFAAAA/f/2//j/+P/9//v//f8CAP3/BAACAAMAAAD9/wMAAwAAAPv/9//9/wEA/v/2//b/+v/+/wIABAAGAAQAAgD+//3//v8AAAIAAgD8//v/AQADAAUACQACAAIAAwD///r/9//4//n/AgAEAAkAAQD4//j/AAAEAAEAAgACAAIA/f/4//n//f8JAAUABAD+//X//v8AAAAABQAAAPj/+P/4/wIAAwAHAAAA+f/7/wAAAQABAPn//v/9//v/AgAAAAIAAAD8//3/AQAGAAQAAwAAAPr/9f/2//3/AgACAP3/+P/y//b/BAAJAAQAAAAAAP3//f/4//v/AQAJAAkAAwD9//v/9v/7/wcABgD9//j/+/8DAAAA/f/9//v/AgADAAAA9//x//X/+/8CAAMABwAEAPv/+P/8/wAAAgD+//3//f/6//3/AQAAAAAAAAAEAAkAAAD4//j/+P/+/wMAAgD6//v/AgAHAAMAAAAAAAAA/P/4//r/+/8CAAYAAgD8//j//f8BAP3//f/4//b/+/8AAAQABgD+//3/AgAGAAQAAAD7/wAABQAHAAYAAAD8/wIAAgACAAcAAAD8//3/AAACAAEA/f8AAAEAAwADAAQA/f/4//r//f/+//3/+//6//j/AAABAAAAAAD9/wAABAABAP3/AAD7//v//f/9//3/BAAEAAAAAAD7/wAA/f/6/wEABwAAAP3/+f/9/wAA+//9//v/BQADAAAAAAD9//v//f8CAAMA/P/7/wAAAgABAAAA+//8/wAAAgAFAAYA/f/7//j/+f8AAAQAAgD8//v/AAD+/wIAAgAEAAgABAACAPv/9v/8/wAABAABAAAAAQAAAPj/AAACAAAAAAD7//3/AAD8//3/+//9/wYABAAHAAIAAAD2//3//f/9//3/AAD+////AAD9/wIAAgAEAP7/+P/9//3/AAAAAAIABAAFAAAA+P/4/wAAAgABAAAAAAD9//7/AAD+/wIAAAD6//j//f8BAP7////8//v//f8AAP3//f/+//3//P/7//3/BAAAAP///f/6//v/AAABAAAA/f/4//f/+//9/wAABQACAAIAAQD6//3/+f/4//v/AAAJAAcABAAAAP3//f/9/wAAAwAAAAAA+//9/wAAAAAAAAAAAAAAAP3/+P/7/wAAAAD9//3/+P/7/wEAAQAAAAAA/f/2//X/+//9/wQABwAAAPz/AAAAAAAA/f/4//3/AgACAAAAAAAAAP7/AAAAAP3//f/+/wAAAQAAAP3//f8AAP//AQACAAAAAQAEAAIABQD+//z/AAAFAAMA/v/7//3/AgABAAAA/f8AAAIABQACAP3/9//8//z//f/9/wAAAAD7//3/AgAGAAAAAAD9/wAAAAACAAQAAAD7//r/+v/+//z//f8AAAEAAAD6//7//v8AAAEA/v/9//7/AQADAAEA+v/1//b/+/8CAAIA/f/7//3//f/9/wAAAgD9//z/AAAAAP//AQAAAAEABgABAAAAAgACAAEAAgD7//z/AAAAAAIAAgACAAYA/v/7//3/+/8AAAEAAgABAAAAAgAAAPv//f8CAAMAAAACAPz////+//7//f/6/wAAAgABAPz///8CAAMABAAAAPr/+P/7/wAAAAABAAIAAwAGAP7//f8BAPz//P8AAAAAAAD7//j//f8FAAcAAAAAAAEAAAD9//z/AAD+//v///8CAAUABAAAAAEAAgACAP/////9//7/+//4//3//f8AAP3//f/+/wAA/f8AAPz/+//9//3//f/9//r//f8CAAUABAAAAPv//f8CAAQAAQD8//b/9v/4//3/AAAAAPz//f/7//v//P/4//7/AgAEAAAA/v/4//r/AQACAAAA+P/2//3//f/2//r//v/9/wAAAAABAAAA/P/7//v//P8BAP3/AAAEAP3/+P/6//v/AAACAP3/+v/1//j/+v/+//r/+P/9//r//f/2//j//f8CAAQAAwD7//j//f/9//3//v8AAAIA+//9/wAAAgAAAP3//f/7/wIAAAD7/wAAAAABAP7//f/7//7/AAD9/wAA+//2//P/+v8AAAEAAQD5//v//f8AAP3/+v/6//z//f/6//f/9v/8//z/AAAAAP3/AAD9/wEA/f/9/wAA/f8BAPr/+v/7/wAAAAAAAP3//P/8//j/+//6//3/AgABAAAA/P/4//b/+/8CAAIA/P/9//j/AAAAAP3/+/8AAAAA///4//r/+//9/wEAAAD9//v//v8AAP3//f/9//3/AgD///3//f/7//z//P8AAAAA/f8AAP3/+P/2//3//f8AAAIA/f/4//j/+/8AAP3/AgACAP3//f/4//j/+//+/wAAAAD9//v//f8BAAAAAAAEAAEA/f/6//j/+P/9/wAAAQACAAAA/f/9/wAAAQAAAP3//f/7//3//v/6//z/BAADAAIAAQAAAAAAAAD9//r/AAAAAAAAAAD+/wAAAAD+/wAABAAAAP3/+//4//v/+P/6//3//f8BAAAAAAD9//3//P/7//j/9v/7//v/AAD+/wAA/v/9/wIAAgD+//r/+P/4/wAA/v8BAP3/AgAAAAAAAAD+/wAA/v/7//v/+//8//v/+v8BAAEA+//6/wEAAAAAAPr/+P/7/wAA/f8AAAAAAAACAAAA/P/+//3//f8AAPz//v8AAAAA/v8AAP3//P/9/wEAAAD9//r/9v/9/wEA/v/7//r/+//9/wAAAgABAAAA/f8AAP3//f/9//7//f8CAAIAAgACAAAAAgD//wAA+f/8/wQAAgAAAPz/+//+/wAAAAAAAAIAAQD9//3//v/9//z////9//v/AQAAAAIA/v/7//v//P/9/wEAAAD+/wAAAgAAAAAA/P/9////AAD+//7/AAD//wAAAAD///3/AAACAAIAAgD9//3//f8AAPv//f8AAAIAAAD7/wAA/v8AAPz//f8AAAAAAQAAAAIAAAD9//7/AQABAAAAAQACAAEAAAAAAAEA///+/wAAAAD9//7/AQABAAEA/f/9//z/AAABAAMAAwABAP7//f8AAAAAAAAAAAEAAQAAAAAAAQAAAP3/AAAFAAYABwAAAP3/AgAAAAUAAgD9/wEA/f8CAAYAAgABAAAAAAD9/wEAAQAAAP3/AQAAAAAAAAD9//3/AgACAAAABAAAAAEA+v/9/wIAAgAGAAUAAQD9//7/AAAAAAEAAAAAAAEAAQABAAAAAQABAAEAAAD9//7/AAAEAAQAAAD9/wAA/f8BAAAA/f/9////AQAEAAIA/f/9//3//f8AAAEAAAACAAIAAgABAAAA+//9//z//f8AAAAAAAD9/wAAAAAAAP3/+f8AAAMA/f8BAP///f8AAP3//f8AAAIAAAABAAEAAQAAAP3//P/6//z/AgAAAAAA/f/6//3//f/7//3//f/9/wAA/f/9//v/AAAAAAAAAAD9//j/+v/9/wAAAQAAAAEAAAD8//3/AAABAAIAAAD7//3//f8AAAAAAQD9//3/AAD+//3/AAD+//3/+v/9/wIAAgACAAAA+//8//3/AAABAAAA/f/9//3//v8AAAAAAAD8/wAAAgAAAP7//f8AAAAAAAD//wAAAAABAAAA/f8AAAAA/f/9/wAAAgAAAAAAAAD//wIAAgABAAEA/f/9/wAAAAAAAAAA/P/+//3//f/9//3//f/+/wEAAAD9//3/+v/7//7/AAAAAP3//f8AAAIAAAD7//v///8DAAMAAQAAAP7//f/8/wAAAQAAAP3//f8AAAAA/P/7//r////8//r/+v/7//3/AgAAAP7//f/7/wAA/f8AAAIAAgD9//3/+v/9/wAAAAAAAAAAAQAAAAAAAAAAAP3/AAAAAAAA/v/+/wAA/f8AAP3/AAD+//v/AAD9//3//f/6//3/AAAAAP7/AQD9/wAA/v8AAAEAAgACAP7//f/7/wAAAQAAAP3//f/9//3//P8AAP7/AAAAAP3//f/9//3//f/6////AgAAAPz/+//+/wAAAQAAAPz/+v/8//3//f8AAP///f/9//7/AAD+//3//v8AAAAAAAD9//z/+/8AAAQAAAAAAPv//f////3////+/wAA/f/9/wAAAAAAAAIAAAAAAP3//P/9/wAA/v/+/wAA+v8AAAAA/f/7//r/+//9//3//f/9//z/AAD9//v/+//7//7//f/9//7//f/7//r//P/9//3/AAAAAAAAAAD+/wAA/f8AAP3//f8AAP///P/8//3/+//+//3//f/6//r//v8AAAAA/f/8//3//P/9//z//v/+//3/AAAAAP3/+v/9/wAAAAABAP3//f8AAAAAAAD9//7/AAAAAP3//f/+//3/AAABAP///f/8//v/AAABAP7//f/8//3/AAD9//3//f/9/wAA/f/9//3//v8AAAAAAAD9/wAAAAD7//3//f/7//3/AAAAAP7//f/9////AAD9//3//P/+/wAAAAAAAP//AAAAAP3/AAD7//v//f8AAP3//f/9//3//P/9//3//f/9/wAA/f/9//7//f/9//3/AAD9/wAAAAD+//z//P/9//3//f/+//z//v////3/+//7//3//f8AAAAA/f/9//3//P8AAAAA/f/7//3//v8AAAAA+//9/wAAAQD//wAA///9//3//P/9//7//f/9/wAAAAAAAP7////9//3//f/9//7//v/9//3//f/9//7//f/6//z/AAAAAAIAAAD9//v//P/9/wAAAAD+//v/AAAAAAAA/P8AAAAA/P8AAP7//v8AAAAAAAD+//3/AAABAAAA/f/9//7//v/9//3//f8AAAAAAAAAAP3//v/9//3//v8AAAEA/v/8/wAAAAAAAP///P/7//v//P///wAA/f/9//3/AAAAAAEAAAD///7/AAD9//3//f///wAAAAAAAAAAAAD+/wAAAAAAAAEAAAAAAAEAAAAAAAEAAQABAAIAAQAAAAAAAAD9/wAAAAABAAAAAAACAAAA/f/9/////v8AAAAAAQAAAP///f/9//7/AAAAAAAAAAAAAAAAAQAAAAEAAAAAAAAA/f8BAAEAAgAAAP7//v/9/wAA/f///wAAAgAAAAAAAAAAAP7/AAAAAAAA//8AAAEA/v8AAAAA+/8AAAAAAgACAAAAAAD9/////f/+/wAAAAAAAAAAAAACAAIAAAAAAP3/AAAAAAIAAAAAAAAAAAAAAAAAAAABAAEAAAAAAAAAAAACAAAAAAD9/wAAAgACAAAAAAD9////AQAAAAAAAQAAAAAAAAD+/wAAAQABAP7//v/+//7/AAACAAIAAAD9//3///8AAAAAAAACAAIAAgACAP7//f8AAAEAAAD9/wAAAAAAAAEAAAD9/wAA//8CAAAAAAAAAAAA/f/9//7/AAACAAIAAgAAAP//AAAAAAAAAQD//wAAAAAAAAAAAAACAAIAAQD+/wAA/f8AAAAAAAACAP///f8AAAAAAAAAAP7//f8AAAAAAAAAAAAAAAD9/wAAAQAAAP3/AAD9//7/AAD9//3//f8AAAEAAgAAAAAAAAAAAAAAAAAAAAIAAQAAAAAAAAAAAAAAAAAAAAEAAAD9/wAAAAABAAAAAAABAAAA/f8AAAAAAAAAAAAA/v/+/wEAAAD///7//f///wAA/f///wAAAAD+//3//f8AAAAA/f8BAAIAAQABAAAAAAAAAAAAAAD9/wAAAQACAAAA///8//7//v8AAAAA/f/9////AAD+//3//f/9/wAAAQD9//7//f/9/wAAAAD//wAA/f8AAP//AAAAAP3//f/+/wAAAQAAAAAAAAAAAAAA/P/7//3//f8BAAAA/f/8/////v///wAAAAAAAP7//v/+/wAAAAD///3//v8AAAAAAAD+//3//f/9//3/AAAAAAAA/f/+/wAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAP3//f/+/wAAAAD9//3//v8AAAEAAQAAAP3//f/8//3/AAAAAAAAAAAAAAAA/f/9/wAAAAD9/wAA/f/+/wAAAAAAAAAA/v/9//3//f8AAAEAAQD+//7//f/9//z/AAABAAAA/f/9//7///8AAAAAAAD+//3////8//3////9//3//f/9//3//v8AAP//AAAAAP3//f/+//3//f/9/wAAAAD///3////+//7//f/9//3//P/9//3//v/9//3//f/+/wAAAAD9//3//f/9//3//f/8//z//f8AAP3/AAAAAP3//f8AAAAAAAD+//3//P/9//3//v8AAAAAAAD//wAA/f/9/wAAAAAAAP7//f/9//3/AAAAAAAAAAD9//3////+//3//f8AAAAA///9//3//f/+//7//f/+//7/AAD+/wAAAAD+//3/AAAAAAAA/f/9//3//v/+/wAAAAAAAAAA/f/9//3//v8AAAAA/v////3/AAAAAAAA///9//3//v/+//3//v8AAAAA/v/+//3/AAAAAAAAAAD9//3//f/9//7//v/9/wAAAAD+//7//f/+/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+//7/AAAAAAAA/f/9/wAAAAAAAAAAAAAAAP7/AAAAAAAAAQAAAP7/AAAAAAAAAAAAAAAAAAAAAAAA/v8AAAEAAgABAAAAAAAAAP3///8AAAAAAAAAAAAAAAAAAAAA//8AAAAAAAABAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAA/v8AAAEAAQAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAQABAAEAAAAAAAEAAAAAAAAA//8AAAAAAAAAAAAAAQAAAAAAAAAAAAAAAQAAAAAA/f8AAAAAAQAAAAAAAAD+/wAAAAAAAAAAAAAAAP7////9/wAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAA/f8AAAAAAQAAAAAAAAAAAAAAAAD9/wAAAAAAAAEAAAAAAAAA/v8AAAAAAAAAAP7/AAAAAP7/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7/AAAAAAAAAQAAAP7//f/9/wAAAAAAAAEAAAD//wAAAAD+/wAAAAAAAAAAAAAAAAAA/v8AAAAAAAAAAP7/AAD+/wAA/v/+/wAAAAD9/////f8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAP//AAAAAAAA//8AAAAAAAAAAAAA/f////7//v/+/wAA/v8AAAAAAAD///3///8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7/AAAAAP//AAAAAP7/AAAAAP7/AAAAAAAAAAAAAAAA/f/9/wAAAAAAAAAA/f/9//7/AAAAAP///v////7/AAAAAP7//f8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD///3//f/+/wAAAAAAAAAA/f/+////AAAAAAAAAAD+//3//v8AAAAA/////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAAAAAAAAAAAAAAAA/v/9/wAAAAAAAAAA/v8AAAAAAAAAAAAAAAD+//7/AAAAAAAAAAAAAP//AAAAAAAAAAAAAAAAAAAAAAAA/v8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAAAAAAAA/////wAAAAD+/wAA/v8AAP7///8AAAAAAAAAAAAAAAAAAAAA/v/9/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAAAAAAAAAAAAAAAAAAAAAP7//v/9////AAD9//3/AAAAAAAAAAAAAP7/AAAAAAAAAAAAAP3/AAAAAAAAAAAAAAAA/v/9//3//v///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/f/+////AAD+//7/AAAAAAAAAAAAAP3//f/9/wAAAAD///7//f/+////AAD9/wAAAAD+/////f/+//3//f///wAAAAAAAAAAAAAAAP3//v8AAAAAAAD+/wAA/v/+//7//v/9//3////9//7//v////7//f/+//3//f/9//3//v/+//3//f/+//3//f////7//v8AAP7//f/+//7/AAD+/wAA/f/+/wAA///+/wAA///+/wAA/v/9//3//f8AAAAAAAD9//3/AAD+//7///8AAP7//f/+/wAAAAD9//3//v8AAP7////9/wAAAAD//////v/9//7//v8AAP7//v/+////AAAAAAAAAAAAAP3///8AAAAAAAAAAP7//v8AAAAA/////////f8AAAAA//8AAAAA/v/9/wAAAAAAAAAAAAAAAAAA//8AAP//AAD+/wAAAAD//////v8AAAAAAAAAAP7/AAAAAAAAAAAAAP7//f/9//////8AAAAAAAD//wAAAAD+//3///8AAP////8AAP7//v/9//3//f8AAP7///8AAP//AAD//wAAAAAAAP///v8AAAAAAAAAAAAAAAD9/wAA/f/9/////v8AAAAA/v/+//3//v8AAP3//f/+/wAA///9//7//v8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+//7//f/9//7/AAAAAAAA/f/+/wAAAAAAAP7//v//////AAAAAAAAAAAAAP7/AAD///7//v8AAAAAAAAAAAAAAAAAAAAAAAAAAP7//v8AAAAA/v8AAAAA/v8AAP//AAAAAAAAAAD///7//v////7/AAD+/wAAAAAAAP///v//////AAD+/wAAAAAAAAAA/v8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+/wAAAAAAAAAAAAAAAAAA//8AAAAAAAAAAAAAAAAAAP7//v8AAP//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7//v8AAP//AAAAAAAAAAD//wAAAAAAAAAAAAAAAAAA//8AAAAAAAAAAAAAAAAAAAAA/v///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAAAAAP7/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD///7//v8AAAAAAAAAAAAAAAAAAAAAAAD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP7/AAD+/wAAAAAAAP7/AAAAAAAAAAAAAAAAAAD//wAAAAAAAAAA/////wAA//8AAAAAAAAAAAAA/////wAAAAD+//////8AAP7/AAAAAAAA//8AAAAAAAD+////AAAAAAAAAAD//wAAAAD+/wAA/v////////8AAP7//f/+//7//v/+////AAAAAP7////+/wAAAAD+/wAAAAAAAP/////9/////v/+//7//v//////AAD+//7//v//////AAAAAAAAAAD//wAA//8AAP7/AAD/////AAAAAAAA/////wAA/////wAAAAD/////AAAAAP//AAAAAAAAAAD//////////////v8AAP////8AAP////8AAAAAAAAAAP//AAAAAAAAAAAAAAAAAAD/////AAD+////AAAAAAAA/v/9////AAD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+/////v8AAAAAAAAAAAAA//8AAAAAAAD//wAAAAAAAAAAAAAAAP7/AAAAAAAAAAAAAAAA//8AAAAAAAAAAAAA//8AAP//AAD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v///wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8AAAAAAAAAAAAAAAD/////AAD/////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD+/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAA//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD9/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=="},"wake":{"format":"s16le","sampleRate":44100,"channels":1,"frames":20800,"pcm":"/f/w//z//P/1//7/AAD6//z/9f/8//D/8f/0//f/AgDx//X/+v/1//j/9f/1/+//9v/v//L/9v/w//j/9//2//L/8f/4//L/9v/x//P/9f8AAPz//f8AAP3/AADz//L/9v/3/+//9/8GAPf/9v/2//H/9//2//L/7//1/+3/7f/t/+//9f/q//L/7v/v/+7/9v/3//H/8P/z//f//P/3//T/+//5//f/9//4//z/9//2//L/7//3//X/+P/4/+//9//1//n/8v8AAPD/9//7/+//7v/v/+7/8P/0//D/AQAAAAIAAAD+/wYACQAIAAsAEAALAAwADQAGAP//9f/g/8X/vv+v/6n/q/+l/7z/yP/O/+f/+v8EABgAGAAYABsAFAAXABYAHgA0AEEARAA8AD0AOgArABQAAwD5/+f/3P/d/9j/yP/O/8//1P/P/9f/0P/V/+X/6//6////CQAYACIAIAAxAB4AIQAjABAADwAFAPr/9//1//X/7v/t/+//9//+//f/9//9//j/9v8DAAAADAAWAAoAFgAQABgAFAAOAA8ACQAAAP7/9v/w/+7/6v/t/+v/5//p/+7/8f/u//D/8//z////AwD5/wUABQAQAAUACAAAAPf/AwADAPr/6v/n/+v/6f/w/+//8P/s/+7/9v/0//H/6v/w//H/8v/1//L/AAAAAPj//f8FAP3/+/8AAAAA7v/v//f/9//t/+//8f/1//D/+v/3//T/7v/u//3/9v8AAPT/+P/4//f/AAAAAAIA/P8AAPP/+P/0//T/9f/4/+f/8//x//D/9f/u//z/AAD0//r/BgD6/wAA///8//r/+P8AAPX/AAD4/wMAAADx//r/8v/1//r/AAD6/wAA+v8CAP7//P8DAAUAAQD//wAAAwD+//f/AwDu//X//f/v//z/+v/z//T//P////7/9P/x//b/9v/3//3/AAAAAPr/AAAGAAAA+P8AAAAAAwAAAAUAAAACAAAACQAFAAAA8/8AAAUAAAAAAPb///8BAAYA/f8IAAkAAAAIAAMA/f8AAPj/AgACAPf//P8CAPv/AAAAAAMA+P/8//z/+P/7//z/AgD4//H/9//5/+z/8//0/wYACQAOABYAGAAgABcAEAAGAAgA/v/4//j/8f/5/wAACAD5//f/+//y/wEA9P/u/+7//P8CAAIA///+////BQAGAA0AEAAGAAIADAAMAAAAAAAAAAAAAQAAAPr/AAAAAPr/+v8FAAEABAAFABAABgADAAgAAAAAAP//9/8GAAkAAwACAAMA9f/8/wAA/v/5/wUACgD4/wAAAAD9/wIA/f8DAAAA/P8CAAIACAADAAAABgAJABIADQALAAYAEAAJAAcACAAKAPr/+//3//f/DAD5//f/9//8//v/+P/9//T/+f8GAPr/BQAGAAAABQD6/wAABgADAAAABwD9//f/BgAGAAAA/v8AAAIABwACAAMABwD9//7/CAAAAAMABAAFAAUAAAD+//r/9//9//n/+P8AAP//AgD4//7/AQD+/wMACQAAAP7//f/5/wAABgD6//3//P8DAAEA+/8AAAUA/v/+/wcA/v8AAPr/BQAIAAgAAwAGAAUACgAAAAYAAAAAAAIA/v/5/wUACQAJAAQA+v8CAP3/9////wgA+P/+/w0A///8/wAAAgAAAPz//P/7//j//f8NAAQABgAIAAIADQANAA0A+v8IAAwACQAGAAAACQAAAP//DQAIAAgACQAIAAkABgAIAAgACgACAAYAEAAGAAgAAAAGAPj/CwASAAcACQD8////+v8FAAMA//8CAAIAAgAAAAAADQAGAP//AAAAAP//AAACAAAA//8AAAIAAwD6/wYAAAABAP//CAADAAIA/f/x//3/AAD+/////P/8/wIA+//8////AgD9//v/AwAAAPj//v8JAAAABQAAAAcA//8AAPj//f8CAP3//f/2//r/DQANAPz//P/9/wAA+v/9/+//+f/9//T/7f/4//j/BQD8//3/9P/9/wAAAQD2//L/7/8AAPz/AwAIAAkACAAFAAAAEAAAAAEA/P/4/wMA/P/4//3/AAD+//b/AwAAAPz/AAAEAAAAAAAAAAAAAAD2//T/8v/0//T/AgDy//T/9f/3//T/CQAAAPb//v/2/wMA+f/+/wAA7v/3/wIAAQD6//j/AgD5//f/+f/+//3/+f/z//b/9v/4//b/+f/w//T/9f/z//H/9v/w//D/9f/8/+3/7//5////6//4/wEA///w/+7/9//3/+7/6f/v//j/9f/4/+7/8P8BAPz//P/5/wAA8P/0//j/AQD+//L/9v8HAPr/+v/o//D/7//u//b/+P/2//7/9//q//j/CwD5//P/AAADAPj//P8CAAYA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DQAXACMAFwAMABkAHAAXAAUABQAWACMAKAAXABQAGAAxAC8AIQAaAB0AHQAeABgAGQAiADEANwAuADIAKAAnABwADAASACMAHQAYAB8AKgArACYAHwAkACkADQAJABYALAAkABsAIgAkACMAFgANACEAGwAYACAAFgAaACAAIgA3AC0AHgAlACAAMgAcABcAJwAoACAAIwAqADAAKAAqAC0AJgAWAA4AHwATABUAGAAdABwAGAAYAB8AGgAYACIAHQAdACAAHAAnACIAGQAbABoAHwAeABsAJgAaABkAJAA2ACgAFQAmACgAJwAhACYAKQAbABsAIQAXABEAGQAbABcAFAAZABkAEAAMABIAEQAPAAkAFAAOABEABwD//wcACwABAAQADgAWAAcABAAOABMABAAHABMACQAGAAgAHAAgAAoACQAaABgACAATABoAGwAJAA8ADAASAAUA/v8NABcAEgAJABEAEgAAAPn/9v8LAAQAAAAUAAEA7P/8/wIA8//4/wcAAgD0/wAADQASABAA/f8DABQACAAJAPz/EQADAP3/BQAMABEA/v/7/wsAAgD2/wMADAAPAAwADQATAAkA7v/8/wsABgDp/+z///8HAAMAAwAUAAoA/f/6/wYACQAMAA0ADgAKAPD/+//+//7/9P8GACQAIgAkABsAFAAEAO//9P/1/xUAGQAjABYAHQAaAA8AFAALAPb/5v/q/woANwA2ABkA/P8HAB8ANQAwABgA+//u//X/AQAEAA8AHQAOABAAEwACAAgAGwAvACYAEwAMABQAGwAqAD8AOQAqAA4A8v/1/xoAIwAWAAcAFAAXAA8ACwAfACYAHgAkACgABgD0/yYAWQAzAOT/EAB4AF4A1//O/3QAqADd/0r/x/+WAKMA2P+b/2YAxQAwAMP/SgDlAF4AV/9u/2EAvwBaACMAeQClAN//bP8/AMEA3f8q/x4AQQGZAEv/xf9EAT8BtP8W/1YASwFIAO7+kv8xATEBhf/I/v7/DQFmACz/TP+WANUAzf9M/9z/jwB9AAQA7P/C/+T/eACmAAAAZ//v/90AtgCf/y//9f/KAGcAYv8v/0wAGwF6AHD/S/83ANIAcAC1/0f/1/+kAGgAmP8o/9P/twBfAIL/E/+V/20AbACs/x3/b/9FAIoA9f9p/5z/cADZACgAnv8JAKQAjQAvAPz/CgB3ALYARQCR/4j/XQDdAIsAKgAPADgAEwCc/3r/qf8CAD8AIgDM/63/4/8AAO7/+/8cAFYAbABRACMALAA5ABgA///X/7b/4f8DAOr/xf/l/0kAXAAaAAQACwAhAAcAkP8t/zf/YP+n/8v/zf/4/woArv/I/2n/4/6u/w0AXwCfALP/0P/HAKgAFAC3/1cAxADv/4b/Zv/y/8cAOAD3/3YAjADVAO8AoQALADj/kv9DAL///v4m/xoALQBY/3z/aACqANf/Lv/p/2IAmv8R/2r/3/+b/7r/iwDPACYApf8mAMIAcgAIAGEAbACL/yL/FADNAOv/cf++AKcBiACB/0IADwEbANT+Zv9bAND/6/6R/9AApACC/4z/igCWAIn/Uf9uAIYAWP8D/+X/PQCP/2j/EwAkAMj/4/84AAsAmv+O/9n/xf9f/2z/4P/x/5r/jf/c/+z/lv+d/+j/3v+u/7r/0//t/+z/5f/m//H/AADf/+H/7P/0/9X/vv/G/+X/+v/6//P/9//v/97/4v/u/9v/1f/j/67/kf+d/7L/uv+v/6j/pf+g/5n/qf+o/5//xP+7/6j/m/+s/7b/s/+l/7r/1v/f/8r/yv/m/+T/4P/h/+P/0P/A/8z/1//H/9b/6v/a/9L/0P/e/9P/wf+7/77/0P/V/8L/xf+4/7b/y/+x/6j/qv+w/8X/zf+2/7b/y//b/7z/ov/E/+b/9v/v/93/0v/j/+b/1v/S/9X/5v/N/7r/zf/K/9z/4P/K/9H/zv/B/8f/t/+3/8P/4f/q/9D/yP/e/+H/6f/U/8z/7/8KAPn/4v/g//j/8//r/wUACAABAAcA7//h/+L/5//m//v//P/N/8T/8P8GANv/0//z//3/7v/f/9j/5v/n/9z/1//j/woABQDw//j/9v/u/wIADAAEAPH/7/8HAAwA+f/f//7/FQATAAIA4P/5/xQABwD//wsADwAHAPj/9f/s/wMA/v/a/87/3v/d/+v/+v/d/9D/vf/d/+H/2f/x/+r/3v8MAAsA6v8NAA8Atv+y/wEAGAAWACsADgAQAC8AOwAYAAsAFQD7/+H/7v/8//X/BwAmABUA//8VADQARQA1ADgAIwAaABgAEAAdAA4A6//5/xoA/P8CACkAIgDX/7n/4P8YAAgAAAA8AE0AFADR/9f//v8oABwADgAHAPf/8v/y/xgAJwAbADsAZwBKAB4ARABsAEIAJQBiAFYAfQBZAIT/Cf96/xIAjwD6AMkAmgC/AHAA4v9v/2v/0P/e/4v/uf9TAIMAWABoAFkA7f/e/9z/hv9H/9b/0wDOADUARQBtAJ8A3QC6AKAAVAAuAFEADADb/y8AYABwAI0AiABXAFMAewA7APT/HABlADMArP+B/9b/4v+7/+D/HgAaAPj/+P/e/9f/0P/D/5r/l//A/+X/6f8GADwAYgCPAK8AqwCGAHAAXAAsADkARQAtABAAHgBNAFIAWgBuAH8AdwBTADoAPQAHANf/7v/+//n/DQA0AFAASwBZAFkASAA+ADMAAQDX/8H/q/+X/6b/y//k//7/KAA2ACIAGAAmACcAMgA3AEQAWgBfAFMAQABFACwAOQA/AE0AXwBXAEQAIAANAAkAEQATAB8ALQAbAAwAIAAoACAAFwAqADMAOwBBADQAHgAKACkAPwAlACYAMAAcACMAMgA3ABwAIAAWACEAIQAbABoAEQAKAP//8f/v//r/8//u/wkAKgAhABMAEAA0ADgAKAAfADIATQA8ACwANgA+ACcA+//1/wUA+//u//X/9v8QABwA9//1//z/yf+b/7n/yf/O/8H/y//h//P/9f/4/xAANAD8/+L/LgCx/17/8v89AFAAbQAjAJv/mP9CAFcAlf/U/4oARAD0/9r/jv/E/7//Wf+G/9z/rf9U/3P/+v8PALv/7v83ABoAKQBvAFEAMgAWAOj/GQBwAGAAOwBwAIMAIQAPAFYAIQD7/y0AFADz/zAAggBkAB4AQwBJAA8ADwA8ADsATABgACwAAgAeAO3/nv/G//P/tv+V/77/4f++/8//AQD6/9//IwBPAC4A/f/y/00ApQCWAFcAYgCqAMsA/QBDAeUApv+2/t/+QP9y/wcAjwCOAIYAfgCtAOoA+QCmAGcAfQBDAND/iv+W/3v/Hf/w/kf/6v9AAGUAfwCtAJoAHwCb/1D/eP+r/43/fP96/2D/e/+O/0//OP+j/y8AfABgADsAXAB6AB4Acv8U/07/sP++/6X/uv/+/yAA6/+a/2n/if+c/3L/P/8t/zYA6gHhAbsAOwBxABIBZQGYAMP+iv3P/loAa/9B/g//FAFPAtwBKAHdAOsAGgHBAIn/wf5D/+b/Q//d/qL/yP/r/0kBNAJRAQ4AIQBZAJz/oP6G/iD/OP8U/9//ygCZAAsAKQCvALwAiQCAAHkAeQBzAFYA/P+f/+H/bgCLAG0AqQAhAWcBQwH8AJwAZwBoAIEAdQANAOv/UACSAD8Ayv+7/wQADAC8/3f/bP+F/63/1v+//5b/lf+d/7f/x/+Z/3H/av9w/1D/Wv+R/8z/9P8WACwAGAAHAPn/9f/3/wIAAQDp/8D/tf/h/w4AEQDt/9j/3P/h/+v/CgATAOP/4P/S/6H/k/+m/6f/ov+c/5H/ff9q/2z/Zv9o/3P/a/9g/1z/cv+L/37/Y/9O/0T/fv+S/2L/Jv8u/zH/3f4B/3P/mv+q/3H/IP82/zP/K/9B/w//5f4m/27/ev9V/zz/N/82/yr/Nf8r/yn/Cf/e/iL/Yv84/wL/RP9e/zv/cv/R/+H/df9B/4D/of9D/+j+N/+h/73/5v9JAJ4AyADPANMAxACaAE4AEgDb/3//Ff/H/oD+Ov4R/hn+Xf6n/tb+7f4H/0b/m//J/7n/lf97/2D/QP9J/3j/mf9//1X/Rf8p/yn/Qf9M/3P/r//F/7L/mP8WAAcBaAH7AEQAFQBjAC8AXf8M/0n/Jv+r/nn+Tf90AMEAIQDE/yoAUgDt//L/rABwAYgB/AChALIAuQB8AMj/tf5x/jr/NADKAHoAx/+i/+b/3f8uAOYA2gC5/5L+Dv4V/pL+QP+P/y//1f7p/nn/RQC0AGcA4f97/w7/mf6j/oX/UABMAAYAZgArAU4B8gDCAM8A2wDUALQAzwAEAQ8BAQHMAHsARQB6AJcAUwDy/7n/vf/V/+7/6v/t/+r/3P/O/8X/g/8l/8n+qv7X/ib/m//g//X/EAA6AF0AdAB7AF0AXwCdAN4A8QD4AP8ABAHwAKkAcABPADUACADv/+H/4P/y/xQALgBKAEMAJQAeABEA7P/M/63/o/+x/9L/9/8kADMAMAAiABoAKAArACoAFgACABYAKQBAAD0AWQB0AHAAXwBYAGAATQAvABwAFQAXABIAIwA2ADAAOAA9AEAAQgAqACAAGgAbABAACwAZADYASgBCAFMAZQBSADYAQQBDADEAKwA1AFoAVQAoABoAJwAbAAAA5f/l//X/CAAKAAkAAQD6/wMA///n/+D/x//D/7j/sv/M/+v/+v/7//f/8f/7/wUAJAAkADQAPgBCAEEAQwBLAFUAWABIAEUAPQA8ADsARQBAAD4ANAAwADAALQAXABEAJAANAPr/9f/j/8z/wf+s/5n/if+G/5X/pf+i/5z/o/+p/67/qv+u/7z/rv+s/7H/s/+1/8f/1P/o/+n/7/8FACkALQAiACkAJgAuACcALQA7AEoASwA+ACoAGQAbAC8AUQBbAGEARABKAEgAOAAhACQALAA2ACYAEAAjACgAMQAaACgAFwD+/+z/5//2/9//3P/2/wAA6f/Z/+P/7v/1//P/8f/t/97/3P/W/9//8P/0//f/AQACAP///f8VACMAIgAhACQALwAyACQAEgADAA4A/v/6//n/7P/o/+///P8HAA8AFQAIAPr/AAANABQAIQA0AD4AOgArADAAKQAaABgAIAAqAB4AFgAjADEAJgAwAE0AVgBAACwAOwAnABgAEgAWABsA/v/y//b/CgD//+7///8GAAQA/v/8/wEABQAAAPj/+P/h/77/x//c//b/EQAlABwAMwAlABQADwD5/+H/0v/O/+f/+f8KAA4AAQD0/9r/2f/V/9T/x//E/+X////v//X/9f/u//b/BwAjACgAFAAYACoAVQBzAIcAiQBXABgA8v/z////FAAPAPb/4//o/83/tf/H//j/HgC+/6z/K/8R/7b/6P0m/on/Tf4b//j/9/45/5//KACI/2H+X//r/iP+gv6S/Rz+JP7m/Y8AzwCP/+D/NwCw/yX9MP2P/zX+TvwF/Yn/BgJFAqkCQQNtAlwAYv1V+8v5Hvpz/ov/XP3N/2QDAQGm/IL9qv+T/60A/AAp/339W/0z/1IAJgAdAR8D9gIbAfEAAgET/4n93f0o/7b/Nf+T/hv+2/0i/kX/fgCbADP/fv0E/bj9mv6y/pv+kP74/U/90P32/j3/Av9m/7X/cP/d/i7+Zf5x/8n/Vf8A/xr/fP8BACsAlf/M/on+hP63/i3/YP/c/g/+8P1a/o3+x/7N/oz+gP6Z/rT+Mf8cAGwAW/+b/U39W/5K/5L/rP0W+gr6D/24/2sC7wIpAOn+hf/D/yMAOwC//9f+Y/6k/Ur8FPxY/bf+nf/a/nn8bPyG/hL/nAAVA+cBWwBLANf/1v59/toAIwKF/lb61/ea+X/9uvyP/OH93/xz/Dr+FwJOBMsEEgTh/0v8Uvw//HX7Av1u/ab98AP8AFb3+v2sAlUBigbqApf9e/0o+fP9EwPIAAgGcQtABhP/4f1bAcr+XPss/HEFgQma/R77pwYECPgBvADnA4T+Evj8+bcC0gTMBE4FogCk+cX+Qwj/Bn0Dvwm8B33/QfpP/GEGmgim/n4CcQq9Bsn/NQT5CY8FzPmx82H5kQVCBxQKagv6/LnwUvKA/CkC2QELBRcG9gxFD5gFFAAh98PxiwD/C6QPrA/zBTUPlw/9Bmr69vJs8GHwXg9tD6IEeQ+BD4/wqQyjD7XwsvCn8KPwqPCl8IrwYw9l8HjwsQFyD2gPvQ19D3/wafBOD0oPTw9W8FLwTg9tD6MPMQye8BjzhA+SD5nwbw8uDxPwOfBeD1APPw9y8Lvw3vDN8LXwqA+08K/wjvCJC0sPYvBm8FIPWQ8H8oHwnA/J8MPwnweGD4IPaQ9J8DjwOg9J8E/wXw97D4XwePByD4Hwg/B/8HzwefBvD+n2afBd8BAKXg+vB00Heg+HD5/wo/DjBH8Pbg839mEPd/Vy8G/wbQ9xD23wYPBVD1cPqQCX+7MOOQ9AD1HwjvNMD60LhQ1aB0vwtvNK8EHwOfAO/z7wS/BN+On3UQ9cD7gDaPBu8G4PbQ9pD6D4YfNd8VXwCf7SAlwDbw/3CZP8Xv2f8KHwovDAC5PwgvCACWAP+/VO8MX0JA8YDw8PU/Ql864OJQ8sDxjyO/Ag9U8PVg9WD3UAU/BP8Iv1Rg9GD0QPkPk28DfwQvAnDEL+R/A79/UNTg9MD5wMWPA59X8EkA+AD2oPafBl8Pv5Pg83DzcPKw/qAB3wKvleD2gPZ/BbD2EPdPB58HnwgPCW8KUPog+O8OH8fQ+GD4HwavBVD14PhfCp8L3wBQOQDzcAdvDwCLP/bfBr+jYPZP7dDtgO7w7cA+IFPPA48DUPSA9jD3oPh/B58GH/SA86D6wEOPBM8K/zFPFn8HHwivCg8KXw2/xUD5oPtQ/QD/v3zPBH9r3wuPCUD3QPag9sDzL7VfDC+3MPiw+HD30PmQWn84jwx/GOD6gP5fyU8KYAEgFo8GLwUPDN9kMPaA95A6nwoPAN+xfxM/2ODwQL/QQqD4oPZg9gDMQEqA33CXUHXg9XD0EMI/8RDosPfQ8p+oj2jv7D+3fwj/CXCxIE7fCj8KbwnvCc8KTwrPDp+TgH/gazDxQPy/ml8OPwJwOICkMPig+jBojwj/CW9R4FRAUGAxT/i/gEADoGpAEGBDEOBgxU9Hvw8/GF/RX5UPTI83bzn/Cc8E/0fPSv8E/ynPKm843yufCG9NQAvftA8vL2XPk18Yvws/tUBZgDCgBKA1kBuPmo+PH99v35/HwE4ggl/8b1KfVo8zz3mgAV/7D1CvF59Mn7ifwK+Gj1fvWp9if35vcM/KEAZv7R99L0kvi//VD+bv+lAocAdPrp+er8hv3E/osBeQCf/T39Cf38+u76fvsH+b332fqI/eT94/+z/5/6jPdt+gv8/fol+3f6v/hz+Sf8lPwk+xL84P0M/qv96/ug+i78wv4PAU0A1ftu+b76fPuu+8v8rPx3+s/6fv3F/ywBcv+8/PD8QP3E+yn6a/le+zv+cACm/4/8iPvS/Dv+Ef9j/iD/vwDx/LD45PrZ/eb+G//g/rr+ev5//Xv9E/6y/ZH9//2f/pj+wPyx+ij8Pv92/+v+I//c/Vn8H/3M/sP/d/8o/9b9bvzx/Cb/vv9T/jr+l/6h/hD/QP/u/pD+bf/JALMALP8a/n/9jP7MAG8BAwDA/v79nf1V/in/dv7p/d39av7k//X/Cf6y/VL+of4x/3T/uf4e/iv+kv14/cn+JABeAUgC8QHk/6D+aP+FAAUAtv52/sb+FgB6AP3+pv4e/3X+2f5X/yX+LP1t/dj+df9g/8//GwDO/ycAPQF6AJX/6/8q/6P+2/8ZAE7//v6K/u7+/P/Z/yX/Tv6Y/eD/DQLnAPn/MwE2AdX+7P2A/l7+K/80ADH/wP0//VH9n/1c/rP/wQCX/03+8P51AAsBigA6ANb/tf6s/k3/jf44/gH/4//S/77/rP8t/2b/bACXACkAk/9R/gr+Vv+ZAHoAPf/E/hAA4ADC/7f+q/7z/iL/S/89AGoA7/54/nP/KQAyAEAA+/9hANMA2QCmACYAyv/I/3oARwBM/4X/awBEAEr/6P7i/uP+R/+S/5f/RABrAS8CNwJVAToA2v+D/3z+Vf7M/m3+g/6Y/ycAWwCiAA0AZf/M/1EAWgAGAJf/d//1/4gAiAAlAMP/1v8XAXICbwGt/53/VwA7AEr/XP/X/10A0QB3AXkC6QLnAv8C7AK9AYcATADz/6//CAAbAD//0P4VAFYBLwFSAIH/Wv9lAA8BoQDk/9r/UQBKAXQCtAJEAaD/xP93ATECPwEgAYkBUwHkAHEBXAKBAgQCLwH4AN8B1gLeAan/pv/dALEB2QGzASEBewDsABoBhAB3AGUAUAAiAYcB0ABrAHcAbwBJAbsCzQJbAj8C9QEhAt8B9ACqAMwBcAIhAYIA5wAhAWABiQFLAYcBewL4AqECdgKcAssCUgI/AhYCfAF0AXQBIAExAYIB5wDe/1EA+QHdAloCPQGmABYBtAHRAY4C9gLyATUBWAEuAb4AzgAxAWIB1QHrArUDlwK0AZwCSgNUA54C+wFDAl8B0/8oAGABnAKdAy4EvAP/AQYBWAGbAdgBAAKyAYIB+wCzAAACgQNcA78CFAMxA7sB/wCDAuYDtwMZA84CKAInAdABuQOYBDwEDAR2A3kBOP9z/+4AFQEGAdsBOgKjAXUCpANSA/gCJQLB/4D+af+ZAcEDIAWQBAwCw/8aANABLgJqAmUD/wMjBIUDUQOtAx0CJAA/AeID7gTgBIYE8QNVA8IB/v/P/30AcAApAS0ClwBV/xoBmAKgAZwCFgTfAiYBmf8J/sX8kvwQ/2sCnwK6AP0BjQXVBiQFDwNkAKr8mf6TBNMFiASjAt4AcAIpBUcEXgBS/Nf7Yf7H/tX99gBwAQX+tP2JAYEFHAaIAjn9Svzx/icB7AEFAH/+v/8rAX8DLALZ/V3/9wN/Al3/XwBmALf9+f7XAmYESwN6AWH+J/ux/HP/8/xF/aIARwFz/q78w/45ALT+VPv3+2f/z/9j/tX+nABOA/8CmQAJAtMC8AAvAPP/+v4IALEC6wCL/jL94Pq2+23/kQCM/gr91/9DA/4CZwEjAgEDwwDM//n/6wDLARIC1wG8/8P9Cf7w/l39jfz5/qD/+v04/hIAzwGbAi8ADv7X/okArgLEAvr/QP31+yz7hfvS/O/8yf0UANEB7wF6ANb9rvzS/hoB+P8W/TH92P7w/e/8Ef7GANkD5AOOAEb9tvyc/noAyAAh/Rn8Zv+wAT0AdP90AHUAOP8e/on+BgIDBE0CIf4Z+6D72f+RA9gBVP6R/fH+VwCcArsC+f8Z/hv+3P46ANUAPv2j++/+1gLIA/kDPwIU/43+m//FAWIDagAM/nH/fP9D/47/AP98/QP9x/9yAu0AmP93A9YDHP7Y+zP+p/5Y/Yn+A/7B/agBIwND/zH9cf/q//H9gP0o/sj/yQKUAuz/Hv+v/kv8n/1TAtMDmQS3AwgALf7l/vj+BAAOAhEB/P+4/sH7E/sw/Tb/nf5h/J37bf3F/8gATQDT/cz6Fvrv+5T+qgD7AgQEhgLj/9z80/oX/bcCSgX4BHAD7P8B/cH9xgB1A5wE0QL3/kz8Yfxz/v3/If7c++79qgAo//779PnJ+2z/eP9+/hf/hv8C/5P/7wJvBbgEZAMEBM8EnwPjAdkCogRgA60C9wNoBGQCUQCEAVwCc/+N/Bj+sADV/gr8Jv1z/Zn6qfhv+Pb4hPrg/En/sQHCAoQB6//4/Q39O/6HAE0D4wPgAcn/A/5f/QT/7ACeAesARwCoAAoBeQASAXkDIATkAEj8bPrU+9f8cfua+l/6w/ki+v/64vph+kP6jPo6+9H7k/sJ/Ob9JP4+/Fz8Bf4w/Xz7efyG/4MBPQGPAEEAmf/P/sb+jf9KAIQAswBrAN7+J/x7+p37Y/0c/ub95PxC/O37wvvO/Oz9X/0y/PT7Cv2F/i3/av+n/9b+7v0G/kD/4ACgAOz+jv4S/4D/yv8n/4n+XP/a/zb/2f53/on9Of0H/sL+wP5J/9//Bv8W/jv+oP4X/2H/z/6b/U/9A/42/qL9qP1b/tv+H//H/gP/k//5/jX/dQAUABH/3v4Q/1D/Sv/v/r/+uP6c/lr+oP56/yj/0P2Q/Z7+jv+J/zP/oP/L/0z/T/+d/1//NP9p/2r/A/9+/p3+Sv9t/4n/4P8rALUAjwAj/4T+Zv8uAOj/ff/a/jn+s/5G/+z+7/5g/1n/bv/A/6f//f56/s/+rP9aAAMB7wAfAKH/gf/r/2AAv//s/kP/y/8NAPD/8f9EAOb/af/z/9QAegCa/5f/EwAhACUAFACS/6/////Q/8v/7/8OAB4Ad/+g/u/+QgCsAPL/CP/w/hQA/QAcAdYAZQBTAG0AEgDZ/y8AVABaACIAfv9w/9v/fwD4AIsAGgDC/z3/WP/p//z/q/8YAN0AXwGEADL/YP87ACEAyf/d/3//z/5S/7oAXgEOAZYANACOADMBIgEBAQwBEwAs/7z/wQDkABgAn/95//z+9/5z/1L/U//p/5QAcAGSAaEASQCOAJQA9wAkATIAU//O/5IAZwCU/xD/Lf/N/3cA0ADSAMEAlAB/AOUAUgHhAGkAhACXADoAhf9A/8j//f9v/z3/sf/Z/3D/s/9jABsAav+i/5kADQGTAFEA3wDKAFcAsgAWAfoAAQG2APn/zP8fAIoAnwBiAFsAjwBtADkA+P8/APQA5AC6AMIAbAAOANn/9//5/7v/s/+q/3D/+f97ABgAof8eALcAeAD8/0UABQFIAUUBQQEcAasAswD3AKwAuwBkAQoB+P/Z/xoAaACpADMA5P8zADYAEwBVAEoAIgA9ACMAKgCLAJQAZgC6AOwAzQC5AO4AQQEfAbwApwB4AO//tP8CAHIAGwHSARkC6wFiABL/DgBYAkgCNgDp/3QA0v///34BiQG4/4D++/4CAeoCNQKq/+79rP71AI0CgwJCAc3/q/8CAQICewGxAMIAbQH3ABwAoADoAI0A4gAJAUUAu/+6/5z/5//XAEkB7QBAAH3/mv82ASUC/wGKAQABUQGYAUoBPAEkAQ0B6ACVAGkAUgAoAK4APwG9AH8AhQCtAPgApwD7/+f/YQCRAIQAwgB7AEIA2QAcAaMAcABcAKYAgQGfAcwAmwDhACkBngHqAaoBHwHJAJQArADmAAYBywBAADQA2gD6ALcAawDf/woAdQAQABL/3f7X//IAYwGEAVYBqwA+AMAAhQGwAWgBaAESAbEALAEpAb0A7QA2AR0BrQAYAPb/aQCMADkANACQANEAmwBOAAQAtv/V/ywARQA1AHoApABgAD4AqwAPAXgBVAHKANkADgG0AKkAPQGzAV4BagAbANIAjQFrAX8Ajf9d/8P/EwAmACUAIQD+//n/0/+F/6v/TgAoAZ4BmAAs/1v/gAC7AHsApAD5ACEBCgFOAPj/WgDWACoBKAERAb0AUgBdAIgAaQCNAPEA0AA7APX/8f8QAMP/Q/9C/5T/1P8XABUAu/96/7T/YQDNAOUAqwCNAOMApADq//v/qQAMAboAbQCkANcAqwC+AI8Atf+O/zMABwCB/57/FAClAKoAe//K/qT/SADr/17/Df9m/zAAjwBjAFUAUgBeAGoAUQANABMAlAC0AEYA4//d/z0AXQAzAGUAqACFAHkAhQA0APn/uv/Y/1EAwP/T/pr+Cv9g/3j/zf8eAMT/TP+j/wsA8f9SANoA6wBkAAIADgAnAIIAzQCeAHUAQwD4/7v/j/+T/8X/+P/0/3r/5v4W/x4AtQBqAMj/tP8IAOT/eP9d/7n/VQC6ADcAaf87/43/tv/1/wQAb/8a/5//QAAsANP/CgBWAHUAqQCjAAYAVv8e/2P/mf9i/5D/CQAQAKr/uP84AC8Atv97/9H/WQA+AN3/wv/q/xsAJgBhAFgAjP8g/3b/uP/O//f/7f8X/8v+ev9AAH8AKwDN/33/R/9a/4P/yf+0/2j/df///ykA7P/k/0QA1wCjAND/q//K/6z/5/9VAEEAKgA2AEMATwDv/4D/ev9h/wn/8/6Y/+D/A/+x/jP/pv/r//v/CAD2/7P/AgBPAPf/wv/k/43/kf/8/zMARwBKACYA0//k/yAA1/+F/83/PwBqADAAmf99/8v/k/+d/wgA2f+M/83/4/+C/1X/2f8zABgAyP/H/9//5v+2/7b/9f/u/9P/5v/M/6P/sf/Y/yUAPADt/5L/kv8OAAsAh/9O/2z/ov+6/7H/uf/a/xwAXQBAALv/af99/3r/nP/N/4L/cv8rAOwA6ABJAN3/8P/+/9H/3P/8//H/zP/O//3/9v+3/5P/rv/l/+T/qP9z/0z/N/+E/8X/yf8YAJYApgB/ADIAtf+L/67/kf+b/+H/1//W/xcAUwB1ALQAjADd/0z/pv9QADAAy//u/0IA/P9s/1j/zP8VANj/Pf/E/sH+Hf/U/2MAdwBgAGoApQDRAH8A8/+d/8//XgCMACwADABZAJIARAC0/3H/p//u/7n/fv9x/47/tv+u/+v/PAAYAN7/qv98/6//HAB6AIkAAQCq//D/HwBeAGAAKAB1AAMB4AAhAMn/3v+8/5j/rv/S/77/r//V/wIA/f8AAD4ARQDy/7//xP/1/zUABQDC/6//oP+V/6//4f/k/9z/+P8PABQAZADPALoAbACyAP8AmAAFAOP/mP+H/9v/lP9V/2v/O/8k/5H/9/9qAOYAlQAbABQAOQAuAAcAxv93/3v/5f8hAP3/9f8BADwAewCZAKoAWwAZAEUAVQAzACAAz//g/1kAsABkAPP/IwA3AMj/qv/W/4z/XP9j/4r/2f/f/+f//v+V/2r/qP9l/0P/zv90AHEABgAGAJMA4gDQAKkAaQCDAJsAbgA3AAkA+/8SAPj/8P/i/9L/FwBSADIAWQBbALD/GP8//97/KQDc/83/NAD1/57/4/8eAMb/d/+n/yAANgAPAFgAlwB/AHwAwwDVAHcALgDa/67/1v8FAC0AXwA0ALH/k/+X/4r/av9m/33/qv8LAFsAJAAnAIgAegD9/6T/mf/D/yoASQDa/4f/v/9KAGYABgDy/z4AhwCaAIYAcACAAIYAVQAXABkAUgA6APL/uP+s/9X/2P/A/6j/jf/V/y0A2f85/x7/cP/F/0sAgQAIALb/GwC7ANwApgBtADoANAA1AD4AQgAWANf/3P/U/5L/xv8NAJr/PP/A/zwAJADk/8f/nf/2/1cAHgDg/wkAEwDJ/6X/cf99/+H/BQAMAFYAiwBoAAwA9P9BAOAA/gBfALX/q/81AJgAcwDp/yv/If+//9r/k/+y/+r/zP+4/xIARgAbAAYAzf+b/wcASQB5ALAAKgC9/xUAYwAMAKH/lv+6/+X/JwD//8T/wP+x/93/SwBAAN//s/+n/6z/5P9NAEkA0f/z/1cALgCu/3D/fP+8/8n/tf+5/8f/4P9JAJgAJQCd/9v/XwBxAPD/i/+o/+3/WAC5AHAApP8z/7T/pwDbAEAAt/+Q/8f/4//k/+X/if80/zj/hf8FAD4A3v98/6b/MADEAKUA8f93/03/S/+K/xAAMgD6/wYAEQATACAA2v+k/w8AmQCXAFkAQgARAHf/Gf+b//P/2v+r/6X/rv+T/5f/sP+d/5n/qv/M//r/FgDi/7P/FQDIAMIAUgAZAAcAEgA5ADQADQD7/wMAIQAdAOX/r/+v/83/3//T/5//lv+w/5z/gv+I/4T/g/+m/7L/yf/B/6v/xv8AAAsAwP91/5b/MACDAE0A9//o/wIACQAvAJAA2wBYAH3/Zf/e//f/2/+3/37/ZP80/yH/kv/F/7D/FAB5AFAAwf9x/1n/a//C/w0AUQBtAFAA8//n//j/8f8pAF4A8f9P/y//wP8qABYANgBhAPr/g/+S/8n/y/+A/13/tv/4/+T/3v8HACEABgDU/5D/aP+f/7T/2v8FAOb/9v88AAQAof+4/wMAWQBHABQACAC8/07/d//3/yQA8P+l/5v/4v8rAAUAsv+m/6r/8f8IAID/H/9V/6j/9v8rAPb/7P8IAOj/1/8jAEMA//+g/73/MwBvAPj/of/k/yAA6P+e/8L/KgAnAKX/dv+t/7r/p/+d/6H/5/9BAC0A2v+i/7D/8v8ZAAoA3v+h/5L/1P/n/+z/HAD9/7v/6P8HALD/NP8r/9T/TgBsAEcAIwAbAAAA5//6/yMAGwC9/2P/M/9Q/4H/oP+4//n/dgBWAJT/Mv9U/5D/BACEAJ8AOgDq/9v/6v/Z/8L/7/8HACoAcgAaAGT/MP+U/zAAYADr/4H/c//W/1AAXgD0/3X/c/8NAFgAAQDf/+L/tf+l/97/9v/d/9r/vv9y/1D/Xv+t//b/wP+S/wMAsADyAIAAxP+Y/6D/zf83AGkAIgCR/z//tv8sAOn/Xv9P/8v/SQAtAKj/aP/z/7YADwGkAO7/cf9Q/5z/uv+4/8L/if9p/8D/8P+1/6r/CwBVADsAwf+l/xEAcABcACIAMAAzAAoA8//9//L/9v/V/47/nv/i//b/CAD+/7v/rv8QACAAnf+M/8X/tv+1/zYAeADn/5D/vf/h/+f/+P+1/1r/fP/n/+//sf+Q/9n/YgCDAD0AAgDj//D/HgA9AGMAWwBYAFkARQD+/8D/vP/r/8P/Uv8r/zv/ef/m/0AAFwDQ/x4AJgC1/5v/xv+j/9//WABKAPf/xf/Q/yEAbAAsAKf/lv/g/yEAGwD9//n/BAAOABYAMAAxAPj/7f/y/7j/ff/Q/0EACgBr/1T/tv8RAOH/kf97/4z/pP8fAHEAOQDO/+T/YQBRAAIA3P/b/xwATgAlAOb/rv/d/0AATwAbAOL//f/4/7v/tf/e/zEAeABwAA4AiP9S/4D/5v/y/8X/lf+W/8P/1//V//r/RABLAE0AWgBMAFcAOQCR/2D/uf///9P/tv8LAEkATgD+/6j/pf/k/+b/6/8SACsA7//Z//L/KwDu/6v/8/8aAMf/mv/K/woAdgCeAGwA9P+w/97/6//O/6v/wf8NADYACADv/yQAVQBdAAgAq/9q/1b/eP/g/zwACwCS/4f/CwBZAGkAVwAHALP/2//6/+b/xP/t//X/5v/G/97/NgAZAKb/l//w/00ATAD4/9X/GgBZAFUACADR/+//+v/4//r/4v+q/4v/p//+/0YAOgDW/2L/J/9o/5X/s/8CAE4ApACDAAUAwP/4/2AAdgBJAP//t/+k/9z/NQBnAHkAmQBmAOb/of/n/xsA7f/S/7L/f/+L//v/kQCxABkAeP+I/5b/Tf/4/iX/o//w/xAA8f/v/zQAZwBsABUAu//E/woAgACiAHwAggCFAGsAQAAGAP//1v+V/53/k/+H/9z/DAAWACIA+f+6/6//qP+h/6X/gv+n//r/PgAdALn/1v9IAGsAXwBUACkA5//9/xMAGwAaAPz/1//8/1UAbwA9AA4A3P/Q//T/3/+d/1f/nv8SAPj/nf9k/5X/zv/A/3P/kf/+/0AATQBLAHAAigCBAG0AQQAeACgAIADO/5H/gf++/+j/kf9//w0AZgAHAMj/LwCCAD4A5P+r/9P/PQA9AOv/qv+P/3T/Zf9y/67/+f9tAJoAHwCc/6//LABrAFQAAgDt/xoANgBRAEgAAQDe/0AAqwBhAJP/S/+g/93/8P/2/9L/gf94/8P/AgAbABwAEACv/3//7v9pAE4A7f/n/xEAEgASABMADgAEAB4APQA1ACkAxv+G/9r/SQBxADEAvf+i/wgANADZ/5j/pP+a/37/af+e//f/DgAeAEIAOwAlADoAHgALAPv/7f8oAHAAVQAyACgARQBuAGkAHQDH/4//af+S/+D//P/g/7//v//V//7/AwDT/9//PAAuAKv/Z/+L/8D/+/87ADgAJgA+AD4AGgADABwASQBEAAsA0P/O/+7/+//r////EwAXACUALgAaAP//y/+F/5T/3f8MAO3/4//w/yUAIgDD/3L/jv/6/y8ADQAJAPb/8f8vAGQAfABZABEA+/89AHMASgAAAPD/4P+u/5T/i/95/8j/QwA3AOb/fv9r/8r/AAAOAF4AjgAmAKv/5P9HABIA1v/g/xUARQBgABMAo/+p/yYAiwBuAAEAhP90/6v/xv/F//f/EADl/8z/8//4/wsAWABcAGAAYgAnABYAHQCz/3T/4f9SAEEAEwD4/9H/m//F/+b/x//K/+z/7v/v//L/7v/9//P/5//x/zMALgCd/1r/hP/R/x4ATwBQADgAAgDJ/9T/CAAlAGIAcAAzAO//5//e/7b/jf+i//3/QgBNABAAwv+K/7L/DQAXAOj/if98/7D/yv/k/wsA+P/M/7n/1P/u/xYACAAKADoAVQA+ADUAHQDt/8f/2v/8/xIAOAA3AO//1//m//X/6/+p/2H/iP/7/1sAfwBIAM3/dv97/9X/7f+1/6f/5v8mADAAFwD2/xkAIAAhAAgA3f/L/9L/5v8EABkAFADw/9P/wv/G/9j/8f8OAAkA4/+c/7v/BgAvACQA7v/H//L/BgC//5D/kP++/wAAMQAzAA4A5f8EAE0AcwBYADIAGgDr/8z/3f/i/+f/4//I/4b/bv+B/4n/Yf9y/8D/+v/+//v/FAAuAEkAQAAdAP7//f/l/8D/2v8QAOj/x/8bAEYALgD6/9X/0v/N/9H/7//0/8L/gP+C/8z/GAD//8H/xv8rADMAt/92/6X/5v/t/9X/6P8eACMADADx/8j/4/89AGUAYAA/APP/yP/E/6//wf8OACsAz/+J/8X/7v/b/7f/c/9k/5L/7/8nAB4A9/+x/7T/GABXABUA1/8MAHAAgQA/APP/yP/V/w4ALwBDAB8AEQAdANb/f/+E/73/6f8KAPX/pv9p/2//lf/7/y4A9f/a/+D/qP9k/8D/RQBiAEEATABaACMA4v/N/wAALgAcAOP/xf/I/9X/0v/B/5//rP/b/9P/9v8fABAAEQAfAPj/sf+H/5v/t//R/9f/w//Z/xoAIQAHABkALwBAAEoAVQBIABEABAATAPb/z/+u/63/2P/s/7b/gP92/4//0f/n/8//uP+7/8P/vP+6/+P/CQAcABEA8//w/wsAKQBAADIAEgAEAD4ATAAPAKv/hv++//n/DwABAN//x/+e/2P/hP/Z//r/9//p/8P/p/+x/+H/AQAQAB8ACgDo/93/6v8JACwAYACBAC8Av//L/xQAFQASACoAQADy/4n/W/9t/2P/fP/Q/wgAGgD0/8n/yP8GACwALAALAPn//v/R/4r/lv/D/+3/EAAwAC8AAgDy/xEAKwASACEACwDJ/8L/6f8iAG8AcwDq/4b/m/+N/1T/bv+q/7L/y//g/+j/BwAlAAAA0P/x/xMA1f+S/7D/6/8gAFwAZwAeAND/tv/T//P/GgAjACwAFwABAA4ALAAwACUACQDR/8D/0v+5/67/5/8QANb/f/9m/6D/4f/+/wsA/v/0//r////+/+P//P8uAD8AKwATACEA+//Z/xUASgAGAJn/oP8OADkA+/+w/57/s//T/8r/pP+L/7D/4/8jADgA7f+N/7n/AAD9/wQADQD5/+r/HAB3AIcAJQARAE8ATwARANn/x//n/yMAMQArABQA3v+2/+X/JQAHAMr/r/+6/7j/jf+h//P/BwDY//7/HADv/7X/wP/5/wwAAAANACUASQBzAHcAdQB3ACYA1//f/1MAdwBPAAUAyv9+/2//of+O/4X/gv+T/6v/3//r/9T/0//x/yUAPgBLACoAAQDe/wkASABCAPv/7v8tAEcARwA+ACkAKwBEAIoAhwA/AM3/iP+o//7/CQC8/4r/tv/e/+b/vP+b/7X/6v8pACwA+f/e/9j/AgAnABkAHgAZAP7/CgAtAEUASQApADIAQgBDABcA9//S/5r/nP+4/+r/BgAPAO//3P8uAI0AVwC0/2//uP8bACAA3v/j/wkAAgD4/wMAIABCAFUAOwD2/6P/r/8AAEAAXQBiADMA6v/M/+v/FQA0ADAA///c//D/GgD3/63/tv8FACMAJQAvAAcAv//O/zAAcAAxANX/3/9DAH0AcQAbALb/u/8SACgA3v+u/8P/EAADAML/2/8nAEUAIwAnAGUAagAsAMb/pv/f/yEAVAA9ALr/c//C/yIAFgD0/xEAGgD+//z/FwAlADgAOQBXAIEAfwAjAOH/6P8UABAA2P+7/7v/zf/v//3/CAD4/+L/+v8cABcAEwAjABgAFAD//+n/CAA5AEkAMQD7/+v/GABRAEEACQDv/xAAKgAaAPf/yf/S//v/QQByACoAy/+5/+r/IgA6AA0A5//V//T/IgA3ABAA4v/t/zYATAAoAAQA7/8MADQANQAJAO7/8f8zAFkAQADu/9j/5v/r/9j/0//F//r/VABFANz/zP8AACgARQBvAHQAOAD2/+//HwAiAAAAyf+3/9X/+v8WAA0A/v8ZAFAAZwBDAPz/1v/O/9r/FQAwACIADgAEABAAHwAgABIABgAQAEQAVAAcAAYAHAAuAAsA4//n//n/9f/z/9j/uP/V//P/FAAlACwALQAbAPD/zf/n/xQAEADv/zAAewBvABIA6P8LACQAPwAjAP7/AQAyAEMAIAD4//L/IwAoAAMA6f/U/8r/vP+z/8f/AAAtABUA/v/x/+L/xP/i/zkAfwBdACoAOwAqACIAFAANABMABgDx/+7//P/2/wcAHABHAE8APgAyAD4AHQDz/9f/w/+2/8P/CAA6ACoA6//I/9f/6//1/xoAKADz/57/kf/Q//L/MABzAGMANAAdAP3/8P/t/wkAUAB4AFMAJQAYAA8AAwACAAAA7P/d//D/3P/R/9z/EAAbAOz/4P/x/+H/vv+h/5n/wv/3/wcAEQAeACYALAAkADIANwARAO//CQAjAC0APgBQADYAAQD9/ygAFADo/+3/7//2/wsAHwD5/8v/wv/9/zgAHQDh/8v/1f/b/+r/9f/i/7b/rP/8/2IAZAAlAAAA2f/N//L/OQA1AOX/tv/2/1IAegA7AOn/8f8QAA0A8P/C/6L/pf/m/wcAxf+e/9j/NQBQAD8AJgAHAPb/5v/j//X/9v8PADoAQwAYAAEAGgAVAND/ov+5//L/CgATABIAEAAdABoAEQDs/9n/3v/I/8P/4P8AACoARQAvABEA7//Z/9P/0P/e/x4AQQA4ACUAAgDh/93/4v/s/wAAIQAZAPD/6//0/+3/9P/7/wsAAgDc/8T/1v/p//T//P8JABgAJQAwACcAGAD9/xEADAADAOn/9v8BAP3/8v/4/xwAPAA4ACIADwD6/87/pv+q/7n/y//e//3/GgAqAAwA/f/e/9T/2f/v//v/FgA3AEAAHgDx/+b/+P8QABIA6/+8/7L/zP8BADIAMwAlAA4ACgADAMn/tv/l/xQAEwD5//H/8v8NABQAGgDl/7n/x//b/8r/vP/U/9z/7/8XAC4AHgD+/+v/4v8EAEIARwACAOP/AAAsAE0ALAADAO//5//X//T/HwAEANL/vf/Q/+//8//e/83/7P8XABIA3f/K//T/AAD2//v/CADt/8j/yv/7/x0AJAAJABcAGwAOAAcAEwAPABAAJQAiAPv/3//i/wIAGwAqACUA9/+i/4H/pf/y/x8ACADX/73/xf/z/w0AIgAbAPH/3P/v////FQAgAAAA/f/4//v/5v/Z/xgAQAAwAAgA5f/T/+r/AAAEAPz/9P/+//T/BgAWACoAFgDq/9n/yf/N/+//AgDy/9r/2//5/wgAGAAfAAgAEQAWAAMA4//b//X/CAAAAP7/+P8XAB4A/P/T/9T/AAAnADoAHAD3/9b/1//b/+P/4v/m////DQAOAAsAEgD5/+b/+f8SABkAEwD8/wkALQAqACIAFAAbABkA7f/M/8r/3v/t//P/4v/T/9r/2P/o/wkAAADr////EQAHAP//HwAxACUACQAGAB0AHwAdAB4AJQATAPj/6v/6/wkACwAHAAEADAATACMAGADp/9L/x//m/xcADADw/+7/EQAaACYAGwAEAPj/JABMAD4AAgDb/+b/FAAYAOz/yv/h/yAALADq/6b/tP/r/xYAOQAxAA8AAAAOABsAHgAeACwAQgBHACcA8P/h/+n/FgAkABcAGAAhAAUAxv+1/9b///8LABUACQD6//v/FAAuACgAEgDe/9L/CwA0ACQA9P/W/9L/1v/2/zgATQAUAAYAIwA7ADsAHwAeABcAIgAFAPH/8P/q//L/6P/f/9//3f/k/wYAAAD3/w4AIwAnACUAIAAkAB0AMgBJADUADgAIAPf/AQAMABkAEgD//9n/7f8OABcAIwAiAAYA4v/f//L/8f/w//z/BgATAAoABQABAP3/8f/9/x8AMAA2ADUANgBDADwAMAAaABIAIQAYAPX/7v8LABUACgDk/9z/+P8gACcADADt/+n/AwARAAAA2//Y/+b/CgAMAPv/8P///wIAAwASACgAIwAiAD0ATgApABcAKQBKAC0ADAAFAA8ABQAEABsAEwDq/63/w//y/w4AJwAgAP7/5v/G/9f/FQA8ACcACQAKAAQA8v8NABcACADj//n/EwAIAO//9/8YAEUAUgA+ABAA7f/0/x0AOQAnAAsAAADi/+D/AAAUAAkAAQDz/9P/1P/l/+z/AgAqADMADgDm/8z/3v8IACQANAA3ACsAMQA6AEQANQAbAPr/xv+7/7r/0f/0/w4ADgACACgASQA4AAUA9P/4//X/8//t//H/DAApACIABgACAAQACgAXABAAGwAYAAoA+f/0/wIAEQAbAAkA0P+e/7r/BgAcAAUA7v/6/////v/6/+X/6v8OACQAKgARAAkACwAcACcAIgAAAN//xv/c/wwALwAtABUA+P/8/xoAHAAPAAkAGgAlABsA8v/b/8v/zP/d/xMAMwAKAM3/s//G/+7/DgAYABMAAwD0//T/8v8HACsANQAUAP3/BwAUABcACQD0//D/AQAOAPD/5v/i//b//v/x/97/4/8DABMACwDx//X/BQAAAAoABgD9//X/BAAWAAQA6P/7/woAKgA2ABgA4P/T//X/BgD+//L/8v/x//b/AAAKABEAIAAmABgA/P/0/9b/4P/r/+D/z//I/97/AQAZAB8A///X//b/NgBQACUA8//j/wcALAAfAPD/2//w/wwAJAAiABkACAADAAAA/P/i/+D/AAAXACEACgDx/+r/1f/M/9n/9P8PABEAEwACAAIABQAkAC8AGwD1/+v/5//x/xsALwAXAOT/4/8QAC4AKAAGAOz/8f8AAN7/xf/f/w0AJwAYAO//y//G/9H/7/8SACkAEgD3/97/5P8JADwAVAAnAAMA///5//D//f/r/+v/4P/T/9r/3//k/9T/6f8oAEcAPQASAAsAAQD8//H/3f/s/wMAFwD6/////f/1//b/BAAfACQAFgARABwAEgAIAAQAAADy//P/+f///+3/6f/8/wcA+f/l/9T/6f8NAA0A9f/0/wsAEAAfACkAGADp/83/zf/k/+//DAAWABMA9//f//H/GgAbAPP/7/8CABkAIgAfAA8ACAD8/+n/8v/q/9n/6P8EABEAAgD6//D/BAASACEACADj/8v/3/8NACQA/v/W/9z/8/8HAAYA8f8CACAADADr/+z/EQAsACYA/P/c/9X/6P/3//n/CAAWABkA+f/6/wYAIAAoAB8ADADv/7//o//Q/woAEgAPAPn/8f/j/8L/xf/l/xMAIwAVAAUA/f/6//z/FgAwADQAGwAEAPX/3v/g//D/EAAiAC0AEwD8/+n/4//a/93/7v/6//n/7v/U/9v/DAA4ABUA1//C/9r/CQArACQAFwAOAAEA/P/+/wIABAAEABcAGQAVAPv/5v/4/xwAHwAPAPL/7//y/+n/3f/M/8v/yP/I/9j/6//2/wgAGQAZABUA///w//P/8P/v/wIACgAFACEANQAcAPH/4v/u/xMAFgAGAPr/9v/9//H/+f8QABYA+v/o/+T/3//p/+X/5//z/xEAIwApABcA+P/y/93/vv+2/+z/GwAYAAkABQANACEAIgAiABcA8//h/9z/6//y/+j/8f8VACAADgD1/97/3v8BAAcA7//h/+L//P8kADQAJAALAOz/1v/m//b/AQAEAAUACQASAA4ACQATAAkA+//v/+D/+/8FAPn/+/8PAAwAEgATAAYAAQADAPr/8f/8/wEA9f/s//j/DgAcACEAFgAAAPv//f/o/+r/+v8YACEAEwAfACEAHAAHAAkAAQD3//L//v8AAOD/zf/W//j/IgAoABgABwDv//L/AwAjACAABQAAAA4AHwAfABcA9P/f/wEAEwAPAPX/8f/8/wcABQADAAkADQAeACIAIAADAOP/3/8AACYALAAhAA4A9P/l/9v/3v/g/9n/AgAkABoA/f/9/yAAIAAXACEADwDu/+D/6/8HABQAKgAeAAcA9f8HACMAHgD8/+z/7v8BAAEACQAVABsACADv/+n/9f8EABIALAAtABsA+P/e/9z/6f8IABgADgDn/9f/8P8IAAoACAAMAAoABwAJAB4AJgArACQAHgAVAAwABAD5/+//AgANABMA9//f/8z/3f8AABcACQD2/+T/4f/r/wEACQAIAAUADwAjABQA6v/K/+X/CwAlAB8AGgARAAoA+v/5//j/+//5////BAABAPv/CwAbACcAKgAhABAA/v////j/7P/i/+r/7v/r/+7/9f8BAPn/6P/l/+z/DgArAC0AFwD6//D/+P8AAAUAEQAPAP3/8v/6/wkAGgAcABMAFgAEAPn/6P/n//r/BAAMAPj/8P/6/wkAAQDv/9P/zf/e//P/+/8QABIA///y/xIALgAsADEAHAAJAPH/7P/3//3/DQAUABEACwAHAAAABQATAPz/AwAKAPD/0P/W/+H/AQAPABAA9f/k//T/DwATAA0AAQARACQAHgD8//P///8RABgAHAAJAO7/2P/d/+b/+f8DAAgADQAJAAkABAD9//f/5P/h/+//AwABAPD/4//3/xEAEgD//+X/8P8BAA8ACAALABgADwD6//7/HQAzABoA4//S/+f//v8IAAIAAwD4//D/AAADAAcAAgAGAPr/9P/x/+D/1P/g//f/FAAkABQA+f/W/9T/9/8YADMAIgAGAPv/BgAJAAsA+//9/wMABwD7/+X/3//s/wMAEwAEAOP/4v/h/wAAAgDz/+7/9/8AAAcAHwAeAAIA7P/l/wUAGQARAPH/1v/i//3/DgASAAYA8f/z//3/CADy/93/3//0/xgAIwALAOj/0P/W/+T/5//h/+z/BQD+//L/+v8PABAA/v/r//L/9v/7/wEA/f8BABQAJgAPAPH/zv/J/+n/CwANAAMA4P/b/+///P8AAPf/9f/5//X/8P/p//T/CgAQAAEA+//6//H/7f/u//3/CQAGAPr//v8IABMAEwAJAPz/AgAGAPj/3P/p//7/CwDz/9f/1f/u/xYAHgANAAYA6//V/9r/5f/2/woABwD5/+7/8P/6/wYACQAQAAsAEAAXAAAA+P/s/wIAEwAgABgA9f/j/+L/6v/8/wEA+P/m/+b/4//m/+z/7P/x/wcAFQATAAYA/f8TACUAFAAOAA0AEQACAPH/4//g/9j/4v/z/wAAAgABAAgAAAD7//n/+f8NABAA/P/n/+L/8f8WADcAGQD0//D/9v/1/+v/9f8HAA4AEQASAAoACwAAAAUACADu/+P/2v/s//j/8P/y/+7/7v/9/wsADQAFAP//DgANAAoAFAAeAB4AFwAXAA4ACAAGAPj/4f/k//T/AQDu/+L/5v/o//P/AAAbAB4ABgDv//D/EgAqACYAEAD2/+X/4P/i/+n/9f8DAAYAAwDt/9L/z//v/x8APwA0ABAA8//8/w0AFwAdAAwABwAHAPL/6P/c/+L/4f/i/+3/AgD///j//v8RACcALAAgAA8AAwD+/xQAHgALAPH/4//0/wQA/v/t/97/4f/9/w0AFgAfACIAFAACAPf//f/6//7/FQAmAB8AAQDs/+T/3v/s//D/BAD9//T/8//z//b/9f8IABwAHQAaAAgA+//5/wAAEgAoACwAFQD6//L/+f/+//L/4//k//n////4//T/CgAiAB0AEwD6/+n/3//o//b/9//9//7/AgD8//b/+v8RABsAGwAQAPv/+f///xQAIgAWAAQA9v/2//j//P8EAPf/+/8FAAAA9P/q/97/0//i//b/+P/m/8v/3/8EABcAGAAQAAAA+/8LAA8AGAAMAAYACQAKAB8AGgAIAPz/9f/6/wMA7f/x/wAADAAPAAIA+//u/+z/+f8NAAwA/P/g/8//zf/h//f/CQAUAA0ABgAQAAsACAAJAAYACQAMABEAAwD+/wYAFgAQAP7//P/3//z/BQABAOT/2v/e/+v/7//s//X/AAAFAAcA9//z/+j/8f8FAA4AEAD8/+3/7//6/wUACQARABEACAD1/+n/4//z/wYACgAEAAMAAAD9//P/+P8MABcAEwAAAOr/7P/3////9/8EAAMA+P/j/9P/6/8GABMAGQAUAAMA+v8BAP///v8FAP3/6P/i/+///P/8/wEAAwAAAPv/7P/z/wQAEwAdABIA/v/i/+v//f8CAAQAAwD9//z//f/y//n/BAAFAAEA//8EAOj/3f/2/yMAOwAuAAwA6P/X/9z/9P/6//P/6f/s/+//AgAJAAwAAwD7/wwABQDs/+T/4f/q/wsAIwAhAA4A9//0/wEAEQD//+7/5v/m//7/EgAaAAcA+//6//r/AwAJAAwAAwDs/9//7f/6//j/8P/2//v/AQD8//j/8//u/+3/+/8DAAEA+v/y//f/CAAZABkABgD///P/7P/7/wIAGQAUAPz/7//3/wMADgAFAPr/+//w//j/3f/P/9j/+f8YAB0ADAD2/+j/4v/1//n/9f/6//f/9P/5/wkAHgAcAA4A/P/x/+X/3f/m/wQAFwAeABMAAQABAPn/AgD5/+7/6v/t//X/8v/1//L/8v/5//7/+f/n/+X/7f8CAPv/9P/t//r/CwAaACcAEwD//+z/6v8BAA0ABwADAAgABwD3/+v/7//4/wIAAgDx/+j/4v/t/wAA//8DAP7/9//r/+j/6P/v//7//P/7//7/BAD///7/CQAMAAEA9//3/wYAHgAhABIACwAFAAUABAAEAPr/6f/b/9z/6//s/+L/1f/e//D/BgAKAPL/5f/s//7/AgD2/+D/2//1/w4AGAASAAYA+P/z//b/8//o/+r/3//t/wMADwARABoAHwASAA0A/v/0//f/+P/s/+n/6P/s//X/8v/0/+z/5f/X/9j/5P/v//T/7f/s/+7/CgAKAAwACwAJAAoA+//w//T/8v/8/wQABgD+//P/6P/s//n//P/o/9z/4P/7/wcA+v/2//n/+v/3//T/9/8IAA8ACwD2//T/9//5//L/7P/r//j/BQAFAAAACAAPABQAEwAJAAAA9///////+v/0//H/9f/7////AgADAPP/5P/i/+7/8f/p//X/EAAOAAgA9//t//b/BwAQAP7/8v/4////+v/w/+////8KABMAAgD1//f/AAADAAoACQDz/+//9/8PABUAAAD1/+//+v8EAPH/4//P/9z/8v////7/9f8CAA8AHAAZAA0ABgAFAA4AEgAJAAIAAAD//////f/7//L/3v/e/+j/8//z//L/8f/z/wQAFQAdAAgA8f/p//f/BAACAPb/7//z/wAADQALAPb/AAAGABMAFAAFAPf/9f8IABUAHQAFAPz/AgAGAA0A9//i/9//5//8//X/8//z//P/8P/p/+3/9/8TAA0ABwD5//z/CwAQABQABwD8//n////3//3/+v8DAA0AFQAQAPr//////wIABgAMAP//8v/p/+j/8f/3//n/9f/2//D/9f8CAAoABAD9/wMAEwAOAPX/6//z/wAAEgAYAAcA8v/z//r/AgAGAAEA/v/2/+//+P8CAAMAAADz/+//9//4/+//8v/7/xAAEAAMAAgA/f8EABAACwAAAPP/6f/x/wUACgAJAPj//v/5//T/8v/6/w0ACAAIAAYA9P/l/+P/9/8RAA4ACADx/+z/7P/u//v/CAAMAPT/8v8BABIAEQAGAPf/+v8CAA0ABwAJAAgAEQAPABIABAD0/+j/7v/4//v/AwD3/+7/5f/z//7/BAD+//X/+P/5/wEAAAD8//f//v8JAA4ACQD1//H///8SAB0AKAAXAAkABAABAAUACgAQAAkADgADAP////////b/7//h/+b//P8AAP7/8//x//X/AwAIABEABADz//r//P8QABQAFgAQAAYAEgAXAAAA7//y/wMACwAGAP7///8HAAgADAD7//b/BQABAAAA/v/2//f//f/0//P/6//y////CgAWABIABgD+/wcABwAKABAAEgAOAAcABAAKAA0AAQABAP3/AQABAPj/+f/+/wcACgAIAAIA//8DAAkABgD///n/9P/7/wMAEgAUAA0A+f/0//f/BQAIAAAA+v/r/+3/AwANAAoACAADAPr/8v/4/wcACgAOAA4ACwAEAP3///8DAA4ADgAJAAIA+f/3//7/DgAXAAgA+P/0//P/+/8IABQAEwARAAYA+//2//b/BAAIAAMA9//6//z/+P/4/wcAEwAPAAsAAwAAAP7/AgAHAA4ADQALAP7/AwABAP3/+//8/wcAAQD9//n/+P8AAAYABwAFAAgACwAOAAsA/P/3//T/AQAAAAIABAAHAAcABwAOAP//9P/3////+/8BAAQABgAIAAcAAwAFAAkADgAPAAMA+P/4//3/BAAFAPz/5//q/+3/7f/w//r/AwACAAgABQAIAA0AEQAQABgAGwAEAPr/9v/3/wEABgAAAAEA9f8BAPz/6//n//P/AAAIAA4ADwANAAAA/v8BAAMA///8//v/AAAFAAEADgANAA4ABQAAAP3/BgAKAAcABgD7//3//v8NABAAEgAMAA8ADQD///j/6//s/+//8v/y//T/9v/9/wgAAwD7//f/9/8GABAAFgAMAPn//v8AAAwAEQAPAP//9v/2/wEAAAD9//f/BAANABYAEQAJAAYABgAPAAsA///5//L/9P/2//z/BwD+/+3/6//v//P/6f/j/93/7P/5/wMACgADAAIACgAVABkADQADAP3///8EAAMA+//5//T/9P/+/wUA/P/q/+n/7//6////AgD7//L/9f/4//X/+P/+//v/AgADAP///v/r/+7///8HAAMA/v8CAAkADwANAAsA///z/+//9P/1//7/BwACAPT/5//k//L/BAAEAPn/7f/q/+7/8f/1//7/DgARAAsABQD8/wIAAQANAAUA///v/+X/5//4//3/AwAEAAMAAQD8//v/+//y//H/9P8CAAMABQAEAPz/+f/7/wEA+//6//z/9//x//b/9v///wcADAAEAP//+//9/wkACAAIAP7/8v/8//z/AAAEAAMA+v/z/wMABQD///X/6//6/wQAAwAEAP//AwALAA0ABAAAAPL/+P/9/wYAAAD3//X/9v/9//3/AgAFAAcAAwD6////BAAAAP7//v/4//D/7v/0//n//P8CAP//+v/+/wcACAAKAAYA/v8AAAAABgAMAAoAAAD9//3///8EAAQAAQAFAPr//v/2//f/+f/7//v/9//0//r/AQD+//f//v///wUAAAD+//P/7f/4//P/+f///wQAEgAUAA0ACAALAAwAAwD7//r/9f/5//r/BAABAPz/9v/w//f/9f/4/wMA/f/6//X/8/8DAA4ACwAPAAgA/f/3//v/BAAFAAsABgADAAkACgD///T/9f8CAAwACwACAPX/9f/6/wIACwABAO7/5P/g//H/+/8BAAMA///8//n/8v/t//T/BAASABMABgADAAMAAQAEAAQABQAGAP//+P/8/wIAAQABAAMA/f/z/+//+f8EAAEA+v/+//3//v/+//3//v8DAPX/5//f/+r/AAAIAAcA/v/8/wEAFAAZAA4AAwD2//T/+f8FAAAA/P/3//j///8GAAIA+/8AAPz/AwD7//n/9f/y//f/AgAMAA8ACwACAPX/8v/x//f/9//2//j//f///woACwAMAAYAAQABAP7/AwD6//f/+P/+/wEAAAD6//f/+P/z/+//9//9//v//P/5//7/AQALABYAFgAVABEACwAOAAgABwACAAAA/P/z//D/8//9////AQD8//z/AAD8//P/+P/+/////P/3//z///8DAAUAAgD///n/+f/8//7////3//n//v/8////BwAHAAoACQABAPX/9f/y//z/+//8/wcADgAFAP7////7//T/7//w/+z/6f/p//P/AAACAAcACQAGAP3/9//4/wIAAgD7//L//P8EAA4ACQAEAAIA/P/3//T/9v8GAAEA9v/z//7/CAD7//f/9P/7//7/+//3//H/7f/t/+3/+P/6//j/9/8AAPr////+//7//P8AAAYABwABAP7//v8HAAUABQD///3////2//v/9v/2//P/9P/4//b/+//+/wAA/f/7//7/AAD5//3/+f/9/wEA/v/8//n/8v/1//X///8EAP3/+//0//L/8f/4//3/AwAFAP7/8//4//n/9//8/wAA+//5////+//2/+3/8/8DAA4ACgD+//7///8EAAkABgAAAP7/AwAEAPr/+v/z//P/8v/x//D/9P/x//b/+//8/wIABQAPABEACAD+//T/9P/6//v//v/8/wAABgACAP//+v/4/wgACgD3//D/8P/5/wMACQAMAAQA9//8/wYABwAFAAAA9v/0//b/8//v//b/+f8CAAIA/v/2//f//P/8//7/AwD+//n/AAAHAAgADQALAAsAAwD7//T/8f/y//j//P////b/8v/8/wcAEAAQAAoA+v/+/wYACwAIAPr/8//7/wkADgAAAP7//f/9/wAA//8CAPz/9f/4/wUABAACAP3/+/////r//P8AAPf/9v////7/BAACAAEAAgADAAcACgABAPX/9f/2//v//P/0//f///8JAAMABQACAP3//f/4//f/9f/2//n/AAAEAAkAAwAGAAMABAD6//n/+/8DAAgAAQD7//v////9////AQD///z//P/5//v///8EAAAA+//6//3/BAD//wIA/f8AAP7/+P/8//z/AAABAPr/+v/5//z//f8EAAUAAQD+//T/+P/y//v/AQAEAAIA/f8FAAcABAAKAAsABgD6//b/+f////v/+f/+/wAACQAKAAIA///4//f/AQAIAAIAAQD4//L/9/8AAAMABAAAAAIAAgD7//X/9f/z//3/CQARABAABwACAP7/AQABAA4ADAAOAAYA///5//3/+/8FAAcABAD9//D/5f/q//b//f8EAAMA///6//v//f8AAAQA+//7//7/AAD//wAAAAAIAAgACQAKAAgA/f/6//f/+v/8//n/AQAIAAoAAQD9//z/AQAAAPf//P8CAAIAAAD+//7/AAAAAP//9//3//T/+f/9/wYAAAD+//7/CgALAAMA/P////j//f/+/wIABAAAAP////8CAAAA+f/1//b/+P/4//H/9//2/wAADAAFAAEA+//6////AQACAAEA///9//v///8GAAgABQD4//f//f8BAP7/+v/7//v/+P/5//b/8//2////BAD+//v/9f/y//X/+P/3//L/9v/7//3/AwAEAAMA/v/8/wQADQANAAkABAAEAAQABAABAAIA///7//n/8v/t//L/+f/5/wAAAQABAP7/+f/4//X//P8DAAkACQAGAAQAAgAEAAkAAwD5//v/+/////z/+f/4//v/AwAOAA0AFAAWAA4ABAACAP3///8HAAQA/P8DAP//AAD7//b/8v/2//z//f/4//b/9P8AAAIABgAHAA0ACQALAAcAAwABAAMACAALAAUA/v8BAP//AQABAPf/+f/9/wMAAQD///7///8IAAwADwAOAAsABQAFAP///P/9/wAAAAACAAMACAADAAEADAAEAAcAAQAEAAcABwAKAAUACwARAAsAAAD4//j/AAAHAAIA/f/x//n/AAAHAAIA+//6/wEABwAFAAsACgAIAAkABQAKAA4AAwAAAAEABAAGAAUABAD9//z//f8EAAYABgAFAP7/AwACAAIA//8DAAEA//8CAAMA///8//n/AgAIAAUA/v/6//r///8GAAwADAAQAAwACQABAAAA//8DAAQABAD+/wAAAAD+////AAABAP3/+f/y/+7/7//3//3/CAAGAAoAAAABAAEAAAD+//j//P/8/wIAAQAAAAAAAAD/////AQACAP3/AgAEAAcABAABAAcACAAJAAYAAAD9//n/9//1//f//P/3//n/9//8/wAA+P/6//z/AAAEAAIA/v/+/wYABAABAAYACQAEAAEA///9//n/AQD+//z////+/wMABAAAAPz////+/wEA+v/1//X/+P/9/wAA/P/9/wAA/v/+/////v8DAAMAAAAAAAEA/P8AAAcABwAGAAEAAAD+////BAABAP//9//2//j/9//4//n//v/4//f/+P/8/wMAAwAAAPz/9//6//f//v8HAAgACAAGAAMA/v///wIABwADAPz/+v/7//r/AAADAAMA///3//P/+v/5//n/+//6//v/+//8//v/+//6////AAD///7/AAADAAQAAQABAAMAAAABAP//AwABAAUAAgD8//3///8EAAMA/v/1/+//6//3//r/+v/z//f/+v/+//n//P/7//3/AAD+//f/AAD+////AwABAP7/BQACAAIA/v8AAAAA/v8AAPj/+P/8//3//v/8//3/9v/4//7/+//3//L/8f/w//f/AAAAAPr//P8AAP7/AwAEAAQA/v8BAAEABAABAP7/+v8CAAIA/v////n/+P/5//3/9//3//j/+//+//j/9//4//j/9v/5//z//f/4//X/+f/9//7/AAAEAAIABgAFAAUAAQAEAAQAAAD///7////+//v/+P/4//T/+f/2//X/9//3//z/9f/s/+//9f/+/wIAAgD///v//P/4//X/+v/+/wAA///8//7/AAAAAAMABAACAAcAAgD//wAA/P/4//r/9//4//f/9f/y//X/9P/3//T/8//3//f/9f/z//T/+f8BAAgACgADAAAA/v/6//z/BQAHAAcABAD///v//f///wIABwABAPL/6v/z//X/9f/1//b/9v/3//r/+P/2//P/9v/z//P/9P/7/wAABgAEAAAAAAACAP7/+//9/wIA/v8EAAQAAAAGAAYABgAFAAIA+//1//L/7f/s/+z/8v/2//z/+v/3//j/+P/6//z//P/6////AgABAP3/+v8CAAEAAgD+//z/8//y//f//P///wAAAAAAAP7//f8DAAQAAAAAAPn/+P/5//f/8f/2//f/9//3//n//f/+/wMABgAHAAUAAQACAP7/AQAFAP///f8AAPz/+v/4//b/8v/2//v/AQAEAP/////8////AwAGAAUA///8//j/+v/+/wIA/v/6//z////7//r//v/9////AwADAAQA/f/2//v/AwAFAAIAAQABAP//BAAEAAEA9//1//b/+P/7//z/+//6/wQAAQAGAP7/+//7//7/AwADAAIAAwD+////AQAGAAgABgD///b/9f/6//7/AgD9/////f8AAAAA/v8BAAIAAAAAAP///P/+/wAAAgAEAAMABgAGAAYABAACAAAA/f8BAAIABgAEAAMAAAAEAAUABAAAAAEACQAEAP7//f/+/wEACQAGAAoAAgABAP3/AgABAAAA/v8CAAEAAgADAAYABgD+//r/9f/0//X/9////wAAAgACAAIAAgAAAAMAAwADAAYABAD//wIAAQABAAEABQAFAPz/+/8CAAgAAwADAAQAAgADAP7//f/9//7/AwACAAIA//8BAAEAAQACAAAA+v/4//3/AQD//wAAAgAEAAMABQADAAIAAAACAP3//f8EAAMABgABAAEA+//9//3//v8AAPz//P/9/wEAAwADAAcABwACAAIA+//2//f/+//4//n/+f/7/wEABQAEAAUAAwADAAYAAQABAAIA+/8AAP3///8BAAEABAABAAMAAAACAP//+//5//3/AQADAAAA/P/5//7/BAAGAAAA///8//f/AwAHAAMA/v/6//7/AAACAAQABAAFAAUABwAGAAEAAQACAAIABQD+//r/9P/0//b/+P/4//X/8f/6//7/AAD///7/AgABAAYAAQD///r//P///wcACAAFAAQAAQABAP3///8EAAQAAAD7//7/AgAAAP3//f////7/+f/9//7/+f/3/wAA/////wAA/v/+//7/AgABAAQAAgADAAEAAQADAAIA/P/6////AgADAA0ABgAAAPz//f8BAP///P/7//7//P/3//f/9f/2//7/+/////z//v/8//3/AAACAAIA/f8BAAYABQAFAAEAAQADAAAABAAEAAAA+//5//v/9//7//f/+P/5//v/AgACAAQA+f/4//f/+//7//3//v8AAAAA/v8AAAUAAAABAP////8AAAAAAwAHAAUAAAD//////P/6//v/+//+//z//f/4//z/+f/+/////P8AAP3/+v/8//3//f///wAAAgABAPr//f8CAAIABAAAAPn//P8BAPz///8DAAYABAD+////AQAAAPz/+f/6//v/+v/8//v//P///////P/1//f/9f/4////BAAEAAEAAAD9/wAAAAAHAAUABQAAAPv//v8BAAIA/v8AAAAAAQD+//7//v8BAAEAAwD/////+//2//f/+f/6//r/9v/4//v//v////v//P8AAAIAAQD+//z/9//6/wAAAgADAAMA//8EAAEA///7//v/AQABAP//+f/4//n//v/+//3//v/8//v/9v/6//n//f/+////AQAAAAEAAAADAAYAAgACAAIA/v/+//v/9//8/wEA/v/6/wAA///+////AQAAAPv/+//4//X/9//4//z//f///////f/6//f/9/8AAP7//v////z//P/8//z//P/+//3/+v/3//r/+f/8//3//P/7//3/+v/5//v/+v//////AAD+//z/9v/4//j/9//+/wAA///8//f//v8DAAQABAAAAAIAAwAAAAYA/v/+/////f/5//n/+f/4//v//f/6//b/9P/3//r/+f/4//b/9/////v//P/8//7//v8BAPz///8DAAYABQABAPz/9//6//7//P////v//P8GAAIA+P/x//v//f8AAP3/9v/3//r//v/7//r/9//1//b/9P/4//j/9//4//3/AAD///z////+/wEAAAD+/wEABgAGAAMAAQAAAAEAAAD9//7/+v/3//v//v8BAAAA+P/3//L/8P/2//b/9v/9/wAA+//7//n/9//5//z//v8CAAYAAAD8//z/AAABAAEAAAD+/wAAAwD///3/+f/8/wAAAgAAAPv/9v/7//z/AAD8//r/9//2//j/+f/3/wAAAAD8//j/+v/2//f/AAABAAMAAAAFAAIABQACAAEAAgD///j/+v/8///////+////AAD///z//f////v/9//6//f/+//8//z//P/+//3/AAAAAAAAAAAEAAYABQD///z//f/9/wEAAgACAAAA/v///wAAAAD+/wAA/v/8//7//P/7//r//f/6//z//P8AAAAAAgAAAAMABQABAPz/9//9//7/AAD+/wAA/f///wEA/v/+//3/+//5//7/+//8//j/+v/+//////////r/+v/5/wAAAQD8/wAA/f/9/wAAAgADAAQAAgABAAAAAwD//wAAAAAAAP//+P/2//7/AAD9//z/+v/3//n/+f/6//v//v8BAPr/+//4//n/AAD9/wAAAQAAAAAA/P8AAAEAAQD///7/////////AgABAAEA/f/6//z///////v/+v/5//z/////////AgABAAAAAQAEAAQA///9//z/+v/7//v/AAAAAP//AgACAAIAAQD9//7//v8AAAEABQAFAAEA//////z/+/////z/AAD8//z/+v/8/wAA//8CAAQAAAD+//z/+f///wAABgAFAP///P/7//3//v8BAP7//f////3/AQAAAP7/AAAAAAQAAgD//wAAAgACAAAA//8AAAAA/v8AAP///f/+//7//v////7/AAABAAEA//8AAAEAAgACAAAAAAD9//7/+v/9/wAAAAD+////AAACAAYABQAHAAIAAwADAAEAAAD+///////8//j//P/7//r/+/////7//v8AAP////8AAP7/AAAAAAAAAgD///7/AQADAAAA/f/+/wAAAQAAAAAAAgABAAAAAgD///7/AAAAAAMABQAAAP7//P/4//X/9//5//z/+//7//v/AAAAAPz//v/+/wEAAAACAAMAAAAAAAQAAwAAAAIAAAD8//3/+v/6/wAA/v8BAAQAAgAAAP3//v8AAAAA/////wAA/f/9//7/9//5//z//f/9//v//v/+/wAA/f///wAA/P/+/wAAAAABAAIAAAABAAAA+//9//3/AAABAAAA/P/8/wAA/v////z//f////n/+P/2//n/+f/7//3////8//r/+v/8//3/+f/8//r/AAABAPz/+v/4//3////+//7//v/9//////8AAPj/+v///wAAAAD+//7//f/8////AAABAPz//P/7//n//v/+/wEAAAD///7/AQAAAAAA+//8//z///////3///////3//f/9//7//f/3//f/+P/4//7///8BAAAAAAD+//7/AAAAAAIAAQAAAAAA/v/+/wEAAQD9/////P//////AAD///3//v/5//r/9//5//z/+v/6//r/+v/4//f/9//5//3//f/5//v/+//8/wQABQABAAAAAgAAAAEA///4//7/AgADAAIAAAD+//z//P/+/wEAAAD5//z/9//3//r/+f/7//n/9//7//7//P/4//j//P/8//r/+f/3//b/+v/8/////v/+/////v8AAP7/AAAAAAIAAQAAAP7//f/9//n/+P/6//7//f/8//r/+f/7//z//v/+//z/+v/8//3/+v/5//z/AAD//wEA///9//3/AAAFAAMABgD///z//f/+/wEAAQABAAAAAQACAP///v/7//r//v/+//r/+f/4//r//f/5//3/AAAAAAEAAQD9//v//f//////AAAAAP///v///wAAAAACAAAA///9//z/+//7/////v/+//7//P/6//v/AAABAP7//f/7//r//P/7/wEAAwABAP3////8//z//f/+/wAA/v8AAP//AQD+//3/AAD9//3////+/wEA/v8AAP7/AAD9//z/+v/8//v//v////7//f/6//z//f8AAAAA/v/+//3//////wAAAgD+/////////wEAAQAAAP3//v/9//z///8AAP/////8//r//v/8//7//v/9/wAA/P/8/wAAAwABAAIA/f/3//v//v/+//z//////wEAAAD//wEAAAAAAAEAAAD///3/AAD4//v/AAAEAAUAAgD+//z//f8AAP///v8BAAAA/v8AAP//AQABAAEA///+/wAA///7//j/+//9//z//f/+//7//P/+//7////+/wAAAAACAP3/AQAAAAAAAQABAP///v/+/wIAAAAAAP3/+v/8//7/AAD//wEA///+//3/AAABAAAA/////wAA/P/8//z//f/9/wAAAQD6//z/+///////AAACAAQAAgAAAPz//v/+/wEA/v////3/+v////7/AAD//////f/9//j///8AAAAA/v/8//r//f8AAP7////8//3//v8AAAAAAAD+/wEAAgAAAPr//P/6//z/AAD///7///////////8BAP//AAD//wIAAAAAAAIA//8AAAAA/f/6//r//P8AAP7//P////z//f/9/wAAAAD7//7/+v/6//z////+//7//v/8/wAA/P/+/wAA//////z///8AAP7//P/8//z////8//z//v/6//r//v8AAAIA/v/5//v/+f/5//z////9//3/+v/6//v/+v/8//z/AAD9//z//P/7////AAABAP///v/7//v///8AAP///P/4//f/9//7//z//f/9//v/+v/9//7//v/+/////P/7//v//P/+//v//v/+//v//v/8//3/+//8/////f/6//r/+v/7//7/AAAAAPz/+P/6//z/BAADAP7///8AAAEAAAAAAP//////////AAD+//7//f/9//n//P8AAAAAAAD//////v///wEAAAD9//z/+v///wAAAAD9//7//P8AAAIAAAAAAAEA/f/+//7/AAD9/////f8BAAIAAgACAAAA//8AAAAA/v///////f/9//7//v/+/wAAAAD8//v//P////7/AAACAAEAAQABAAEAAgAAAP//AAAAAAAAAAACAAEA///+////AAACAAcAAwABAP7//v/+/////v8AAAIAAAD///7/AAAAAAAAAAABAAAAAAAAAAEAAQABAAAAAgAAAAAAAAABAAAAAAAEAAEAAgD//////////wAAAAAAAP3//f///wEABQAAAAAAAAD+//7/AAACAAIAAQD+/wAAAQAAAAMAAQAAAAAAAAD//wAAAAACAAEAAAABAAIAAAABAAQAAAAAAAAAAQD//wAA/P/+/wAAAAABAAEA/v/9//7///8AAAIAAAAAAAEAAQABAAIAAAADAAIAAAAAAP//AAABAAEAAAD//////v8AAAAA/v/+//z//P8AAP//AAD9//7///8BAPz////////////+//3//v8AAP//AAD7//r//P//////AAD+/wAAAAD+//z//P/+//3//v/9//7////7//n/+//9//7////8//3//f/8//7//P/8//z/AAD8//7////8//7//f/7//z//P/4//j/+P////7//f/+//z/+//+/wAA/v/+////AgD9/////P/5//z/+//7//j//P/8////+v/8//z/+v/8//v////+//v////+/////v/+/wAA/f/7//r//P/9//7//f/8//3/+//8//3//P/9//7/AAD+////+//7//r//v/8//v/+//8//7/AAD///7//P/9/////v/+/////f/6//3//f/9//3//v/7//z/+f/6//z/+v/7//n/+v/7//v/+v/+//z/+//+//z//f/8//v///8AAP7//f/8//7////+//3//P/7//3//f8AAAAA///9//z//f///////P/+//z/+v/8//z//f/////////9//z/+f/+//v//P/5//r/+//8//j//P8BAAAAAQD//wIAAAABAP///f///wAA//8AAPz////+//7///8AAP7//P///wAA+//+//7//P/6//z//v/8//z//f/8//z//f8AAAAA///+//3//v8AAAAA//8AAP7///8AAAAAAAACAAAAAAD//wAAAAD+//v/+//+/wAA/v/+/wAA//8AAAAA/v////7/AAD//wAA/v////7/AAACAAAAAAAAAP3//v/9////AAD///3/////////AAD+/////v/+//z//f/8//3//v8AAAAAAAD/////AwACAAAA/v/9/wAAAAADAAEAAAAAAP//AAD///z/AAAAAP3//v/7//r//v/+//3//v/+////AAD9//3//////////f/+/wAA//8AAP//AAAAAAAAAAAAAAAAAQABAAEA/v/9//7////+//z///8AAP///f/9//3/AAAAAP7//v/8//z/+v/9/wEAAQAAAAAAAAAAAAAAAAAAAAAAAwAAAP3/AAD//wAAAAAAAAAA/v/7////AAAAAP7///8AAAAAAAD+//3///8AAPz///8BAAIAAAAAAP////8AAAAAAAD+/wAA/f8AAAAAAAABAP//AQD+/wAAAAAAAAAAAAAAAAEA///9////AAAAAAAAAAD//wAA/v8AAAEAAQABAAEAAAD///7/AAAAAAEAAAAAAAEAAAABAP7///8AAP//AAAAAP///P/+///////+//7//f///////////wAAAAAAAP//+//8////AAD8///////+/////f8AAP//AAAAAAAA/P/8//z/+//+/wAA///8//7//////////P/+/wAAAAABAAAA/v8AAAAA///9//7//P///wAAAAAAAAAA//////3//v/+/wAA/v/9/wAAAAD///3//f/+/wAA/f/+//z//P8BAAAA/f8AAAIA///8//7/AAAAAP3/AAD9/////f/8/wAAAAAAAAEAAQD///z//v/9//7//f/9//z//P/8///////9//3//f/+/////////////P/9////AAAAAAAA/f/8//3//v8AAP3//f/7//3/AAAAAAAA/v/9//7/AAD8//z//v///////f///////f/7//7///////7//P/9////AAD//wAA///+/wAA/v/9//7//f/8//3//P/8//3/+//8//v//P////z//v/9////AAD///7//v///wAA//8AAAAAAAD+//7/AAABAAIAAAD//wEAAQAAAP3////8//7///8AAAAA////////AAD+//3//f/+//3//f8AAAAA//8AAAAA/v8AAAAAAAACAAEAAQACAAAAAgABAAAAAAAAAAAAAAD+//7/AAD9////AAD//wAAAAAAAAEAAAAAAP7//v///wAAAAABAAAAAAABAAAAAAABAAEAAgD///3//////wEAAQACAAAA/////wAA//8AAP///f/+//3//v8AAAAAAAAAAAAAAgAAAAAAAAAAAP///v/8//3/AAAAAP/////+//3////+/wEAAAD7//z//f/9//7//f/+/wAA/v/+////AAABAAAAAAAAAAAA/////wAA///+//7//P/+/wAAAAAAAP/////+/////v///wAAAAD+////AAAAAP7/AAAAAP///v8AAP3//P/8//7///8AAP7//v/9//7/AQABAAAA///+/wAAAAAAAAIAAgAAAAAAAAAAAP3//P8AAP//AAD9//3//v/8//3/AAACAAAA/v/+///////+/wAAAQD///z//v8AAP7//f//////AAAAAAEAAQAAAAAA/v/+/wAAAAAAAP////8AAAAAAAD+////AAAAAAAAAAAAAP////8AAAAAAAD+/wAA/v/9//3//////wIAAAD+/////v/+////////////AQD+//3//v8AAAAAAAD///////8AAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAD/////AAD9/////////wAAAAAAAAAAAAD+//7///8AAAAA/v8AAAAA/v///wAAAAAAAAAAAAAAAP//AAAAAAAAAQAAAAAAAAD+/wAAAAACAAAAAAD///7/AAAAAAAAAAD///7///8AAP//AAAAAAAAAAAAAAAAAAAAAAAAAQAAAP///v8AAAAAAAD///7//v////7/AAAAAAAAAAAAAAAAAAD9////AAACAAAAAAAAAP7/AAAAAP3/AAD//wAAAAD///3////9/wAAAAD/////AAD/////AAD///3//v/+/wEA//8AAP///v/8//z//f////////////3//f///wAA/v/8////AAD//wAAAQAAAP7/AAABAAAA/v/8//7//f///wAA/v/9/////P////////////7//v////3//P/9//z//f///wAA/v/+//7/AAD///7//P/+////AAABAAAAAAAAAAAAAAD/////AAAAAP///////wAAAAAAAAAA///8//v/+//7//r//P/+//3//v/9//3//f/+//z//f8AAAAAAAD//wAAAAAAAAAA///9//7//f/8/wAAAAAAAAAAAAD////////9//z//P/9//z//P/7//z//f/8//7//f/9//3////////////+//7//f/9/wAAAAACAAAAAAD//wAA/v///wAAAAAAAP///v/+/////f/+//7//P/+//z///////3////////////+//3//f/9//7////+/wAA//////7///8AAAAAAAD+/wAA/P/9/wAAAAAAAP7//v8AAAAA/f/+//3///////7///8AAAAAAAD//wAAAAD+/wAAAAD9////AAAAAP//AAAAAP7/AAD//wAA/////////P///wAAAAD/////AAABAAAA///8////AAD+//7/AAD+/wAA//8AAAAAAAAAAP7//////wAAAAD///////////3//v8AAP//AAAAAP7//P/+/wAA/f/+//3///////7//f/9//3//v/9//////8AAP7///////7/AAD///z//f/+/////v8AAP///////wAAAAD//wAA///9/////P/+/wAA/v/+////AAAAAAAA/v/9/wAA///+/////f////7//v/9/////f////7/AAD///3//f/9////AAAAAP//AAD//wAA/P/9//3//////wAAAAD///7/AAAAAAAAAAAAAP7//////////v8AAP7///8AAP/////+/wAA//8AAAAAAAAAAAAA///9////AAAAAAAAAAABAAEAAAAAAAAAAAAAAAIAAAAAAP////8AAAAAAQAAAP7/AAD///7//v8AAP////8AAAAAAAD//wAA/////wAAAAAAAAAAAAD//wAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v/+/wAA//8AAP////8AAP////8AAAAAAAAAAP7/AAD/////AAD///////8AAAAA///+//7/AAD///7///8AAAAAAAAAAAAAAAD///7///8AAAAA///+//7//v/+/////f/+/wAA/v8AAAAAAAD+/wAAAAD9////AAAAAAAA//8AAAAA///9////AAD9//7//f///////v8AAAAA/f/9////AAAAAP7/AAAAAAAAAAAAAAAAAAD9////AAAAAAAA/v/9//7//v8AAP///v/+//3//f//////AAD//wAAAAD9//7//v/9////AAAAAP7/AAAAAAAAAAD+/wAA/////wAAAAAAAAAA/f////3//////////v/9/wAAAAD+/wAA/////wAAAAAAAP/////+//3///8AAAAA/v8AAAAAAAAAAP//AAD//wAAAAD//wAA//8AAAAAAAAAAP/////+//3/AAD///////8AAAEAAAAAAP///v8AAAAA//8AAAAA//8AAAAAAAAAAAAAAAAAAP//AAAAAP//////////AAABAAAAAAD//wAA//8AAP//AAAAAAAAAQAAAAAAAAAAAAAAAAABAAAA//8AAP//AAAAAP7/AAAAAAAA/////wAAAAD//wAAAAAAAAAAAAAAAP//AgAAAAAA///+/wAAAAAAAAAAAAABAAAAAQABAAAAAAAAAAAAAAAAAAAAAAABAAAAAAD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAD//wAA//8AAAAA//8AAAAAAAAAAAAAAAD//wAAAAD+/wAAAAD/////AAAAAAAAAAACAAEAAAABAAAAAAAAAAAAAAAAAP////8AAAAAAAAAAAAAAAAAAP///v8AAP//AAAAAAAAAAD///3//v8AAP/////9////AAD//wAA//8AAAAA/////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAA/v///wAAAAD//wAA//8AAAAA//8AAP////8AAP//AAD+/wAA///9//7///8AAAAA///+//////8AAAAAAAAAAAAA////////AAAAAAAA/f/+///////+////AAD//////v////7//f/+//3//v/9//7//v8AAAAA///9//3////+/////v/+////AAAAAAAAAAD//wAA/v/+/wAA/P/+//7///8AAP7/AAAAAPz///////7////+//3//P/+//z////+//7//f/+/////f/9//z//v/+//3//f/+//7//v/9//7///8AAAAA//8AAP//AAAAAAAA//8AAAAA//////7///8AAP7/AAD+/wAA/v/9//z//P/8//7//P/8//7//v////3//v///////f/8//3//v////7///////7//v/+//7////+//z////8//3//v/8//7/AAD+//7//f/9//z////9//3//v/9//z//f/+/////f/+//z//v/9//3//v/8/wAA//////7//v/9//3////+//z//v/8//7//v/+//7//v/+////AAD+//7//f/+//3//P/8//7///////7////+///////+//7////+//z//P/8//3////9//3////9//z//f/9//3//v/+/wAAAAD+//7//v/+//7//f/+//7//f/9//7/AAD+/////v/+/////v/9//3//v/+//3////+//7//v/9//7////+///////+/////f/+/////v8AAP//AAD///3//////wAAAAD+/////v/+/wAA/v8AAP///v///////////wAA/////wAA//8AAP////8AAP//AAAAAAAA//8AAP///v/////////+//7/AAD//wAAAAAAAAAA///+////AAD//wAA//8AAAAAAAAAAAAAAAAAAAAA/v8AAAAAAAAAAAAA/////wAAAAAAAAAAAAD//wAA//8AAP//AAD/////AAAAAAAAAAAAAAAA/////wAA//8AAAAAAAAAAP7/AAAAAAAAAAAAAAAAAAAAAAAA///+////AAAAAP/////+/wAAAAAAAAAA///+////////////AAAAAP////////7/AAD/////AAD///////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v///wAAAAAAAP///////////v////7///8AAP//AAD+//7/AAAAAAAA//8AAAAAAAAAAAAAAAAAAP//AAD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//////3//f//////////////AAD//wAAAAAAAAAAAAD///7/AAD//wAAAAD/////AAD//wAA/v//////AAAAAP7//////////v///////////wAA///////////+//7////+/////v/+//z////////////+//////////7/////////AAD//////v/9//3//v8AAP///v///wAA///+///////////////+/wAA//////7//////wAA///+/wAA/v////7////+//7//v/+///////+//7///8AAAAAAAD//wAA/v///////////////////wAAAAAAAAAAAAD///////8AAAAA/v///////v////7////+//7//v/+///////9/////f/+/////////wAAAAAAAAAA//////7///8AAP///////wAA/////wAAAAAAAP////8AAP7////9/////v///////v8AAAAAAAD+///////+////AAAAAAAAAAAAAAAAAAD///////8AAAAAAAD//wAAAAAAAP////8AAP7///8AAP7//////wAAAAD+////////////AAAAAP//AAD+//7//v///wAA//////7//v///wAA//8AAP///v8AAP7//v///////////wAAAAAAAP///v8AAAAAAAD//wAAAAD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//AAAAAAAAAAAAAP7//////wAA///+/wAAAAD//wAAAAD+/wAAAAD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8AAAAA//8AAAAA///+//7//////wAA//////7//////////////////v///////////wAA/v8AAAAAAAAAAAAAAAAAAP7/AAAAAP///////wAAAAAAAAAA/////wAAAAD//wAA//8AAP////8AAAAA/v8AAAAA////////AAD+/wAAAAD//////v8AAAAA//8AAAAA/////wAA//////7//f8AAP////8AAP///////////////wAA//8AAP//AAD///3//v/+//7/AAD///7//v/9//7//v///////v/+//7//v8AAP////8AAAAAAAD+/////v/+////////////AAD///7//v/+//7////+////AAD///7//v/+/////f/9//////8AAP7///////7////////////+/////v/+//3//v/+//7//v/9//7//v////7////+//7//v////3//v/+/////////////v8AAP///v/+//7//P/+//3//v/+/wAA//////////////7//f/+//3////+/////////////v/+//7//v/9/////f/+///////+//////8AAP7//v/+////AAD+//7//v///////////wAA/v/+////AAD//////v////7//////wAA//////7//v////7/AAD+///////+//7//v/9//7//v///wAA//8AAP/////+/////v//////AAD////////+//7//v/9//7///////7//v/+//7//v////3//v/+//3//v/+//7////+//7////+//7//v////7////+/wAA/v/////////+////AAAAAP////////7///////7//v/+//7////+//7//f/+/////////////v/////////+//7//v///wAA//////////////7//////wAA/v////7//////////v8AAP////8AAP//AAD/////AAD/////AAD//wAA//////7////+/////////wAA//8AAP/////+///////+//////////////////////8AAP///////////////wAAAAAAAAAA//8AAAAAAAAAAAAAAAD+/wAAAAAAAAAAAAD//wAAAAAAAAAA//////////8AAP////8AAP//AAAAAAAA//8AAP////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//AAAAAP//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAP////8AAAAAAAAAAAAAAAAAAAAAAAAAAP//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//AAAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAAAAAAAA////////AAAAAAAAAAAAAP///////wAAAAAAAP//AAAAAP///////wAAAAD//wAAAAAAAP//////////AAAAAAAAAAAAAP//AAAAAAAAAAAAAAAA/////wAAAAAAAP///v///wAA////////AAD/////AAD//wAAAAD//wAAAAD+/////////wAAAAAAAAAA////////AAD//wAAAAD//wAA/////wAAAAAAAAAA//////////8AAAAA////////AAD/////AAD///7///8AAP7/AAD/////////////AAD//wAAAAD///////8AAAAAAAAAAP//////////////////AAD//wAAAAD///////8AAP///////wAA//////7////+/wAA/////wAA//////////////////8AAP//AAD///7/////////AAAAAAAAAAD+//////8AAP7//////////////////v///wAAAAD///////////////////7///////7////////////////////+////////////AAD/////////////////////AAD//////////wAA/v////7//////wAAAAD//////v///wAA/////////v////7//v///wAA////////AAD//wAAAAD//wAA/////wAA//8AAAAA//8AAAAA///+/wAAAAAAAP///////////////wAA/////wAAAAAAAP7///8AAP//AAAAAP////8AAP///////wAAAAD//wAA/////wAA//////////////////8AAAAAAAD//wAA/////wAA/////wAA//8AAAAA//8AAP////8AAAAAAAD//////v/+////////////AAD//wAA/v///////////////////////////wAAAAD//wAAAAD//////////////////wAA/////wAA//////////8AAAAA////////AAAAAAAA/////wAA//8AAAAA//8AAP///////wAA//8AAAAAAAAAAAAA//8AAAAAAAAAAAAA/////wAAAAAAAAAAAAAAAP//AAAAAAAAAAD//wAAAAAAAP//AAAAAP////////////8AAP////8AAAAA/////wAA//8AAP////8AAAAAAAAAAAAAAAD//wAAAAAAAAAA//////////8AAP//AAAAAP/////////////+////AAAAAAAAAAD/////////////////////AAD//////////wAAAAD/////AAAAAP////8AAP//////////AAAAAP////////////////7//////wAA/////////////wAA//8AAAAA/////wAA//8AAP//AAD//////v////////8AAAAAAAD+//////////7///8AAP////8AAP///////////////////////wAAAAAAAP///////wAA//8AAAAAAAD//////////wAA///////////////////////////+/////////////////////////wAA//8AAAAA////////////////////////////////AAAAAP////////7//v/+/////v////7////////////+/////v////////////////8AAAAA//8AAAAA//////////8AAAAA//8AAP///////////v/+////AAD//////////////////wAA//////////8AAP//////////////////AAD//wAA/////wAAAAD//wAA//8AAAAA//8AAP//AAAAAP////8AAAAA/////wAA/////wAA//8AAP//AAD/////AAAAAP//AAD//////////wAAAAAAAP////8AAP////8AAP//AAAAAAAAAAAAAAAA//8AAP//AAAAAP//AAD/////AAAAAAAAAAAAAP///////wAAAAAAAAAAAAAAAAAAAAD/////AAD//////////wAA//8AAAAA//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/////wAA//8AAAAA////////////////AAAAAAAAAAD//wAAAAD/////AAD/////AAD//wAAAAAAAAAAAAAAAAAAAAAAAAAA//8AAAAAAAAAAAAA//8AAAAAAAAAAAAA/v////////8AAAAAAAAAAAAAAAAAAAAAAAAAAP//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8AAAAAAAAAAAAAAAAAAP////8AAP//AAAAAAAAAAAAAAAAAAAAAP////8AAP//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////AAAAAAAA/////wAA//////////8AAAAAAAAAAP//AAAAAP//AAAAAAAAAAAAAAAA//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8AAAAA//8AAAAAAAD///////8AAAAAAAAAAAAA//8AAAAA//8AAAAAAAAAAAAAAAD//////////wAAAAAAAP///////wAA//8AAAAA//8AAAAA//8AAP//AAAAAAAAAAAAAAAA/////wAAAAAAAAAAAAAAAAAAAAD//////////wAAAAD///////8AAAAA////////////////////////AAAAAP///////wAAAAD//wAA////////////////////////////////////////////////////////////////AAD//wAA////////////////AAD//wAA/////////////////////wAA/////////////////////////v///wAA////////////////////////////////AAD/////AAAAAP//AAAAAP////8AAAAA//8AAAAA////////AAD//wAA/////wAAAAAAAAAAAAD/////AAD//////////wAAAAD///////8AAP//////////////////AAAAAAAA/////wAA////////AAAAAAAAAAAAAAAA/////wAA//8AAAAAAAD/////AAAAAP//////////////////////////AAAAAAAA//8AAP//////////////////AAAAAAAA//8AAAAA//8AAP///////wAAAAAAAAAAAAAAAP///////wAA////////AAAAAAAA/////wAAAAAAAAAAAAD///////8AAP//AAAAAAAA/////wAA//8AAAAA//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//AAAAAAAAAAAAAP///////wAA//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////AAAAAAAAAAAAAAAA/////wAAAAD//wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAA//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAA/////wAAAAD//wAAAAAAAAAAAAD/////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAAAAAAAAAAD/////AAD///////8AAP//AAD///////8AAAAA/////////////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP////8AAAAAAAAAAP///////////////////////wAAAAAAAP////8AAAAAAAAAAAAAAAAAAAAAAAD/////AAD//wAAAAAAAAAAAAAAAAAAAAD///////////////////////8AAAAA//8AAAAAAAD///////8AAP//AAAAAP///////////////wAAAAAAAAAAAAAAAAAA//8AAAAAAAD//wAA//8AAAAAAAAAAP////8AAAAAAAAAAAAAAAD///////8AAAAAAAAAAAAA//8AAP////8AAAAAAAD//////////wAA/////wAAAAAAAAAAAAD//wAAAAAAAAAAAAAAAAAAAAD/////AAD//wAAAAD//wAAAAAAAAAAAAAAAAAAAAAAAP///////wAAAAAAAAAAAAAAAAAAAAAAAAAA//8AAAAAAAAAAP//AAAAAAAA//8AAP//AAAAAAAAAAAAAP//AAAAAAAAAAAAAAAAAAAAAP//AAAAAAAA//8AAAAAAAAAAAAAAAD//wAAAAAAAP//AAAAAP////8AAP///////wAAAAAAAAAAAAAAAAAA/////wAAAAD//////////wAA//8AAAAA//8AAAAAAAAAAAAAAAAAAP//AAAAAAAAAAAAAAAA////////AAAAAAAAAAAAAAAAAAD//wAAAAD//wAAAAAAAAAAAAD///////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/////wAA//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAAD//wAAAAAAAAAAAAAAAAAA//8AAAAA//8AAAAA//8AAAAAAAAAAAAAAAD//wAAAAAAAAAAAAAAAAAAAAAAAP//AAD/////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD/////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD//wAAAAAAAAAAAAAAAAAAAAAAAAAA////////////////AAAAAAAA//8AAAAAAAA="},"press":{"format":"s16le","sampleRate":44100,"channels":1,"frames":1103,"pcm":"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"},"ringer":{"format":"s16le","sampleRate":22050,"channels":1,"frames":3712,"pcm":"AACkBgMLEvqt41zsahbuMMsO3ttP06H+GisxJUP0aNHk5JYXdC4/D7TeNtVm/TQo/iMi9ifUVOU3FQ0smw9f4RHXTvxxJcsi3ffJ1szlBBPDKd4P3ePk2Ff72yKYIWz5SNlU5v4QjCcOEDTmp9p/+mQgYCDb+qbb4+YXD20lJhBi6F7cxPkWHjEfJvzt3XvnWA1iIy4QceoN3iD55xsCHlb9E+Ab6L0LbCEmEFnsqN+V+NgZ1hxl/h7ivuhCCo0fEhAj7jvhHfjlF68bXP8N5Grp4wjCHe4Pyu++4r33FxaMGjQA5OUV6p8HCxzCD1nxNeRp92AUcRn3AKPnxep4Bmcaiw/I8qDlKffFElkYpwFG6XTraQXZGEcPH/T75vn2QhFKF0MC1eoo7HEEWhf/Dl71SujW9tYPPhbOAlDs2eySA+8Vsw6C9o7pvvaDDjsVRgOz7YvtwgKTFF8OlffF6rL2SA1AFK4DAu877gcCTBMDDpH48Ouy9iEMTBMJBELw5u5fARESqA14+QzttvYJC2ESVQRt8ZLvyADqEEgNT/ob7sb2Cgp9EZkEhPI+8DwAzg/oDBP7Iu/a9hYJnhDNBI3z4fDE/8MOgwzL+xrw9fY3CMYP+QSH9IXxWP/IDR0McvwJ8Rn3Zwf7Dh0FbvUk8vX+2Ay5Cwr97fE996QGMw41BUr2wPKd/vULUQuV/cjyaff0BXMNSQUV91jzUf4dC+kKEf6U85n3TQW8DFUF1ffr8w3+VgqGCoX+W/TJ97EEDQxZBYn4e/TV/ZYJIgrx/hf1/fclBGELWQUw+Qf1of3jCL4JTP/G9TH4ogPBClUFzPmO9Xb9OwhaCaT/bvZp+CYDJgpNBV/6EvZS/ZsH+wjw/w33pPi6Ao4JPQXn+pL2Nv0EB5sIMACl99z4UwIDCS0FZ/sJ9x79eAY7CHAANfgY+fcBewgZBdv7gfcK/fQF4weoAMD4UPmfAfcHAQVK/PH3/vx5BYcH1wBA+Yz5TQFpB9cEvvyN+Ar92QToBvcACPog+vsAkQZ3BET9X/ky/S0EMQYJAcv6rfqwAMYFFgS8/SL6Xv2OA4UFEQGB+z/7dgAFBbQDJ/7f+pT9/gLXBBEBKvzN+0IATwRKA4f+lfvN/XgCKwQJAc78WvwcAJ4D3gLb/kb8D/4AAoYD9QBk/e78AADyAmwCJ//6/Fn+iwHaAtkA+P2J/e7/SALtAWj/sf2x/hsBIAKuAI/+Nf7m/5EBWQGm/3/+I/+mAEMBagBC/x3/7v+UAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACkBgMLEvqt41zsahbuMMsO3ttP06H+GisxJUP0aNHk5JYXdC4/D7TeNtVm/TQo/iMi9ifUVOU3FQ0smw9f4RHXTvxxJcsi3ffJ1szlBBPDKd4P3ePk2Ff72yKYIWz5SNlU5v4QjCcOEDTmp9p/+mQgYCDb+qbb4+YXD20lJhBi6F7cxPkWHjEfJvzt3XvnWA1iIy4QceoN3iD55xsCHlb9E+Ab6L0LbCEmEFnsqN+V+NgZ1hxl/h7ivuhCCo0fEhAj7jvhHfjlF68bXP8N5Grp4wjCHe4Pyu++4r33FxaMGjQA5OUV6p8HCxzCD1nxNeRp92AUcRn3AKPnxep4Bmcaiw/I8qDlKffFElkYpwFG6XTraQXZGEcPH/T75vn2QhFKF0MC1eoo7HEEWhf/Dl71SujW9tYPPhbOAlDs2eySA+8Vsw6C9o7pvvaDDjsVRgOz7YvtwgKTFF8OlffF6rL2SA1AFK4DAu877gcCTBMDDpH48Ouy9iEMTBMJBELw5u5fARESqA14+QzttvYJC2ESVQRt8ZLvyADqEEgNT/ob7sb2Cgp9EZkEhPI+8DwAzg/oDBP7Iu/a9hYJnhDNBI3z4fDE/8MOgwzL+xrw9fY3CMYP+QSH9IXxWP/IDR0McvwJ8Rn3Zwf7Dh0FbvUk8vX+2Ay5Cwr97fE996QGMw41BUr2wPKd/vULUQuV/cjyaff0BXMNSQUV91jzUf4dC+kKEf6U85n3TQW8DFUF1ffr8w3+VgqGCoX+W/TJ97EEDQxZBYn4e/TV/ZYJIgrx/hf1/fclBGELWQUw+Qf1of3jCL4JTP/G9TH4ogPBClUFzPmO9Xb9OwhaCaT/bvZp+CYDJgpNBV/6EvZS/ZsH+wjw/w33pPi6Ao4JPQXn+pL2Nv0EB5sIMACl99z4UwIDCS0FZ/sJ9x79eAY7CHAANfgY+fcBewgZBdv7gfcK/fQF4weoAMD4UPmfAfcHAQVK/PH3/vx5BYcH1wBA+Yz5TQFpB9cEvvyN+Ar92QToBvcACPog+vsAkQZ3BET9X/ky/S0EMQYJAcv6rfqwAMYFFgS8/SL6Xv2OA4UFEQGB+z/7dgAFBbQDJ/7f+pT9/gLXBBEBKvzN+0IATwRKA4f+lfvN/XgCKwQJAc78WvwcAJ4D3gLb/kb8D/4AAoYD9QBk/e78AADyAmwCJ//6/Fn+iwHaAtkA+P2J/e7/SALtAWj/sf2x/hsBIAKuAI/+Nf7m/5EBWQGm/3/+I/+mAEMBagBC/x3/7v+UAGAAAAA="}}};
/* Original iOS5/6 PCM, embedded by the build. */
(function(g){
'use strict';
g.createPhoneFeedback=function(readState){
 let ctx=null,resuming=null,pending=null,epoch=0,destroyed=false,lastPress=-Infinity,lastHaptic=-Infinity;
 const buffers=new Map(),voices=new Set(),clock=()=>g.performance?.now?.()??Date.now();
 const visible=()=>!g.document?.hidden;
 const audible=()=>{const s=readState();return !destroyed&&visible()&&s.sounds&&!s.muted&&Number(s.volume)>0;};
 function dispose(v){voices.delete(v);try{v.source.disconnect();v.gain.disconnect();}catch{}}
 function stop(v){try{v.source.stop();}catch{}dispose(v);}
 function cancel(){epoch++;pending=null;resuming=null;for(const v of [...voices])stop(v);try{g.navigator?.vibrate?.(0);}catch{}}
 function buffer(kind){
  if(buffers.has(kind))return buffers.get(kind);
  if(kind==='snap'||kind==='shatter'){
   // Short damped impacts, inside the phone's existing mute/volume path.
   const rate=ctx.sampleRate,glass=kind==='shatter',n=Math.floor(rate*(glass?.18:.125));
   const b=ctx.createBuffer(1,n,rate),out=b.getChannelData(0);
   let low=0;
   for(let i=0;i<n;i++){
    const t=i/rate,v=(Math.random()-.5)*2;
    low+=(v-low)*(glass?.42:.174);
    const bite=(glass?v-low:low)*Math.exp(-t*79)*.79;
    let tail=0;
    for(let k=1;k<=(glass?7:4);k++){
     const dt=t-.0029*k*k;
     if(dt>0)tail+=(glass?Math.sin((12100+k*3571)*dt):low)*Math.exp(-dt*172)*.38/(1+k*.45)
    }
    out[i]=bite+tail+.29*Math.sin(t*(glass?1790:970))*Math.exp(-t*83)
   }
   buffers.set(kind,b);return b
  }
  const clip=g.HS_STAGE_ASSETS?.phoneSounds?.[kind];
  if(!clip||clip.format!=='s16le'||![1,2].includes(clip.channels)||!Number.isInteger(clip.frames)||clip.frames<=0||clip.frames>clip.sampleRate*2||clip.sampleRate<8000||clip.sampleRate>96000)throw Error('Missing phone PCM');
  const raw=g.atob(clip.pcm);if(raw.length!==clip.frames*clip.channels*2)throw Error('Invalid phone PCM');
  const b=ctx.createBuffer(clip.channels,clip.frames,clip.sampleRate);
  for(let channel=0;channel<clip.channels;channel++){
   const data=b.getChannelData(channel);
   for(let i=0;i<clip.frames;i++){const offset=(i*clip.channels+channel)*2,word=raw.charCodeAt(offset)|(raw.charCodeAt(offset+1)<<8);data[i]=(word>=32768?word-65536:word)/32768;}
  }
  buffers.set(kind,b);return b;
 }
 function voice(kind){
  if(!audible()||ctx?.state!=='running')return false;
  try{
   while(voices.size>=4)stop(voices.values().next().value);
   const pcm=buffer(kind),source=ctx.createBufferSource(),gain=ctx.createGain(),v={source,gain};source.buffer=pcm;
   gain.gain.value=Math.min(1,Number(readState().volume)/16);source.connect(gain);gain.connect(ctx.destination);
   source.onended=()=>dispose(v);voices.add(v);source.start();return true;
  }catch{return false;}
 }
 function flush(){const cue=pending;pending=null;if(cue&&cue.epoch===epoch&&clock()-cue.at<=260)voice(cue.kind);}
 function unlock(){
  if(!audible())return Promise.resolve(false);
  try{
   if(!ctx||ctx.state==='closed'){const Audio=g.AudioContext||g.webkitAudioContext;if(!Audio)return Promise.resolve(false);ctx=new Audio();buffers.clear();}
   if(ctx.state==='running'){flush();return Promise.resolve(true);}
   if(resuming)return resuming;
   const ticket=epoch,context=ctx;
   // resume() is invoked synchronously inside the input gesture, not in a timer.
   const resume=context.resume();
   const promise=Promise.resolve(resume).then(()=>{
    if(ticket!==epoch||destroyed||context!==ctx)return false;
    if(context.state!=='running'){pending=null;return false;}flush();return true;
   },()=>{if(ticket===epoch)pending=null;return false;}).finally(()=>{if(resuming===promise)resuming=null;});
   resuming=promise;return promise;
  }catch{pending=null;return Promise.resolve(false);}
 }
 function play(kind='press'){
  if(!['press','lock','wake','ringer','snap','shatter'].includes(kind)||!audible())return false;
  const now=clock();if(kind==='press'&&now-lastPress<45)return false;if(kind==='press')lastPress=now;
  if(ctx?.state==='running')return voice(kind);
  pending={kind,at:now,epoch};unlock();return true;
 }
 function haptic(kind='tap'){
  if(destroyed||!visible()||!readState().haptics||typeof g.navigator?.vibrate!=='function')return false;
  const now=clock();if(now-lastHaptic<55)return false;lastHaptic=now;
  try{return g.navigator.vibrate(kind==='mute'?18:kind==='hardware'?12:8)!==false;}catch{return false;}
 }
 function suspend(){cancel();try{ctx?.suspend?.().catch?.(()=>{});}catch{}}
 function destroy(){if(destroyed)return;cancel();destroyed=true;buffers.clear();try{ctx?.close?.().catch?.(()=>{});}catch{}}
 return {play,unlock,haptic,cancel,suspend,destroy,get diagnostics(){return {state:ctx?.state||'uninitialised',voices:voices.size,pending:!!pending,buffers:buffers.size};}};
};
})(window);

(function(){
'use strict';
const root=document.getElementById('hs4s-demo'), stage=root.querySelector('.stage'), live=document.getElementById('hs4s-live');
const D=window.HS_DATA,T=window.HS_MOTION,hud=root.querySelector('.hud'),overlay=root.querySelector('.overlay'),toast=root.querySelector('.toast');
for(const [key,value]of Object.entries(T))if(typeof value==='number')root.style.setProperty('--motion-'+key,value+'ms');
const reduced=typeof window.matchMedia==='function'?window.matchMedia('(prefers-reduced-motion:reduce)'):{matches:false};
const S={route:'lock',asleep:false,off:false,volume:9,ringSilent:false,release:0,recent:[],tab:'upcoming',show:0,photos:D.photos,photo:0,zoom:1,resumeRoute:'home',booting:false,photoPan:{x:0,y:0}};
let feedback;let gestureAbort=()=>{};let animations=[],navVersion=0,hudTimer=0,toastTimer=0,bootTimer=0,playerTimer=0,modalReturn=null;
let recentPage=0,recentEditing=false,recentPointer=null,recentHold=0,recentSuppressUntil=0,overlayVersion=0,overlayClosing=false,recentOutside=false;
const scrolls=new Map();let currentView=null,musicView=null;const volatile=new Map();const pref={get(k,f){if(volatile.has(k))return volatile.get(k);try{return localStorage.getItem('hs-'+k)??f;}catch{return f;}},set(k,v){volatile.set(k,String(v));try{localStorage.setItem('hs-'+k,String(v));}catch{}}};let wallpaper=pref.get('hs27-wall','lucio');if(!['lucio','blue','red','drops','artist','midnight'].includes(wallpaper))wallpaper='drops';
const appRoute=route=>({order:product,catalog:'music','show-detail':'shows',photo:'photos'}[route]||route);
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const names={chatgpt:'ChatGPT',soundcloud:'SoundCloud',store:'App Store',chats:'Чаты',calls:'Алло',pack:'Стикеры',ig:'Instagram',gold:'MIDAS',tee:'MASQUE',music:'Музыка',shows:'Афиша',photos:'Фото',contact:'Контакты',settings:'Настройки',telegram:'Telegram',vk:'ВКонтакте'};
const vector=(body,bg='#fff')=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><rect width="60" height="60" fill="${bg}"/>${body}</svg>`;
const leaf=['#ff9b06','#ffce00','#8acb27','#24c4b8','#188bed','#834ce0','#f33d97','#ff4348'];
const teeth=(cx,cy,r,n)=>Array.from({length:n},(_,i)=>`<path stroke="#4e4f54" stroke-width="${r*.051}" transform="rotate(${360*i/n} ${cx} ${cy})" d="M${cx} ${cy-r}v${r*.195}"/>`).join('');
Object.assign(D.icons,{
tee:`<img class="teeIcon" src="assets/585a39d36cd5.jpg" alt="">`,
shows:vector(`<text x="30" y="13" text-anchor="middle" fill="#fc2946" style="font:9.1px -apple-system,Arial">Календарь</text>`),
photos:vector(leaf.map((c,i)=>`<rect x="22.7" y="2.8" width="14.6" height="24.8" rx="7.3" transform="rotate(${i*45} 30 30)" fill="${c}" opacity=".79"/>`).join('')),
music:vector(`<defs><linearGradient id="t" x1="0" x2=".95" y1=".2" y2=".8"><stop stop-color="#ff5242"/><stop offset=".45" stop-color="#ff2663"/><stop offset=".8" stop-color="#7149e8"/><stop offset="1" stop-color="#00b6f9"/></linearGradient></defs><path fill="url(#t)" d="M45 9Q45 7 42 7.6L22 11.6Q19 12 19 15V37Q19 39 16.8 39.5C10 40 7.8 43 8.5 47.3S14 53 18 51Q24 49.5 24 43V23Q24 21.8 25.3 21.5L39 18.6Q40 18.5 40 20V33.5Q40 35 38.3 35.4C31 36.3 29 39.3 29.5 43Q30.5 49.5 39.4 47Q45 45 45 39Z"/>`),
settings:vector(`<defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#f8f8fb"/><stop offset="1" stop-color="#999da6"/></linearGradient><radialGradient id="r"><stop stop-color="#f8f8f9"/><stop offset="1" stop-color="#85868c"/></radialGradient></defs><rect width="60" height="60" fill="url(#s)"/><circle fill="#33343a" cx="30" cy="30" r="26.4"/><circle fill="url(#r)" cx="30" cy="30" r="25.3"/>${teeth(30,30,25,48)}<circle cx="30" cy="30" r="19.3" stroke="#424549" stroke-width="2" fill="none"/>${teeth(30,30,17.8,38)}<circle cx="30" cy="30" r="12" stroke="#43474b" stroke-width="3" fill="none"/><path stroke="#565960" stroke-width="2.5" d="M30 30V17M30 30l-11 7M30 30l11 7"/><circle cx="30" cy="30" r="4" stroke="#46494f" stroke-width="2" fill="#aaa"/>`),
telegram:vector('<path d="M8 28 49 12q3-1 2.4 2L44 48q-.8 3-3.4 1L29 40l-6 6-1-11 21-17-26 15-9-3q-3-1 0-2" fill="#fff"/><path fill="#bddced" d="m17 33 6 13 3-9 17-19Z"/><path fill="#95bad0" d="m23 46 6-6-3-3Z"/>','#20a6df'),
contact:vector(`<rect x="54" y="6" width="6" height="16" fill="#39a9fc"/><rect x="54" y="22" width="6" height="16" fill="#5ed370"/><rect x="54" y="38" width="6" height="16" fill="#ff9851"/><circle cx="27" cy="30" r="22.5" stroke="#9e9ea2" fill="#fff"/><clipPath id="person"><circle cx="27" cy="30" r="21.4"/></clipPath><g clip-path="url(#person)" fill="#99999f"><ellipse cx="27" cy="25" rx="9" ry="11.4"/><ellipse cx="27" cy="50" rx="19" ry="13"/></g>`,'#dedede')
});
D.icons.gold='<span class="goldIcon"><img src="assets/6ec0612d635f.jpg" alt=""></span>';

const legacyIcons={music:'M8 18V5L21 2V15 M8 8L21 5 M8 18C8 22 1 23 1 19C1 16 8 15 8 18 M21 15C21 19 14 20 14 16C14 13 21 12 21 15',shows:'M2 5H22V10C18 10 18 15 22 15V20H2V15C6 15 6 10 2 10Z',photos:'M2 3H22V21H2Z M4 18L10 11L14 15L18 10L21 14',contact:'M8 6A4 4 0 1 0 16 6A4 4 0 1 0 8 6 M4 22V19C4 11 20 11 20 19V22Z'};
let iconSerial=0;
const icon=k=>{if(k==='chatgpt')return '<span class="gptTile4" aria-hidden="true"></span>';if(k==='soundcloud'||k==='store')return stampApp(k==='store'?1:0);if(['pack','calls','chats'].includes(k))return extraIcon(k);if(k==='gold'||k==='tee')return modelTile(k);if(k==='ig')return '<span class="igTile"><i></i></span>';const i=['gold','tee','photos','shows','music','telegram','contact','settings'].indexOf(k);if(i>=0){
const day=new Date().getDate();return `<span class="clayIcon" style="--sx:${(i%4)*100/3}%;--sy:${i>3?100:0}%">${i===3&&day!==28?'<span class="day">'+day+'</span>':''}</span>`}
 const prefix='icon-'+(++iconSerial)+'-';return (D.icons[k]||D.icons.contact).replace('Календарь',new Date().toLocaleDateString('ru-RU',{weekday:'long'})).replace(/id="([^"]+)"/g,(_,id)=>'id="'+prefix+id+'"').replace(/url\(#([^)]+)\)/g,(_,id)=>'url(#'+prefix+id+')');};
const app=k=>`<button class="app" data-app="${k}" aria-label="${names[k]}"><span class="tile icon-${k}">${icon(k)}${k==='shows'?`<span class="calendar-day">${new Date().getDate()}</span>`:''}</span><span>${names[k]}</span></button>`;
const fmt=t=>Number.isFinite(t)?Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'):'—:—';
const clockFormat=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit'}),time=()=>clockFormat.format(new Date());
const status=dark=>`<div class="status ${dark?'dark':''}" aria-hidden="true"><span data-time>${time()}</span><span class="carrier"><svg width="17" height="12" viewBox="0 0 17 12" fill="currentColor">${[4,6,9,12].map((h,i)=>'<rect x="'+(i*4.4)+'" y="'+(12-h)+'" width="3.1" height="'+h+'" rx="1"/>').join('')}</svg><svg width="15" height="12" viewBox="0 0 20 16"><path d="M1 5Q10 -2 19 5M4 9Q10 4 16 9M7 12Q10 10 13 12" stroke="currentColor" fill="none" stroke-width="2.7"/></svg><i class="battery"></i></span></div>`;
const nav=(title,back='home',right='')=>`<div class="nav" data-parent="${back}"><span></span><h2 tabindex="-1">${title}</h2>${right||'<span></span>'}</div>`;
const slider=(kind,label)=>`<div class="slider" data-slider="${kind}"><span class="slider-label">${label}</span><div class="slider-thumb" role="slider" tabindex="0" aria-label="${kind==='unlock'?'Разблокировать':'Выключить'}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="Сдвиньте вправо">→</div></div>`;
function announce(s){live.textContent=s;}
function notify(s){clearTimeout(toastTimer);toast.textContent=s;toast.classList.add('visible');toastTimer=setTimeout(()=>toast.classList.remove('visible'),1900);announce(s);}
feedback=window.createPhoneFeedback(()=>({sounds:root.dataset.sounds==='true',haptics:root.dataset.haptics==='true',muted:S.ringSilent,volume:S.volume}));
function sound(kind='press'){return feedback.play(kind);}
function syncMuteSwitch(){const input=root.querySelector('[data-hs4s-key=mute]');input.checked=S.ringSilent;input.setAttribute('aria-checked',String(S.ringSilent));input.toggleAttribute('switch',root.dataset.haptics==='true');}
function primeAudio(){if(root.dataset.intro!=='true'&&!S.off&&!S.booting)feedback.unlock();}
for(const event of ['pointerup','touchend','click','keydown'])root.addEventListener(event,primeAudio,{capture:true,passive:true});
root.addEventListener('change',e=>{if(e.target.matches('[data-hs4s-key=mute]'))syncMuteSwitch();});
// An independent spring-loaded cap. The hardware switch underneath stays usable.
const mechanism=root.querySelector('.homeAssembly'),cap=mechanism.querySelector('.cap'),coil=mechanism.querySelector('canvas'),steel=coil.getContext('2d');
let hits=[],loose=false,switchDelay;
function stressHome(){
 const now=performance.now();
 clearTimeout(switchDelay);if(loose||S.asleep||S.off)return;if(now-hits.at(-1)>510)hits=[];hits=hits.filter(t=>now-t<1950);hits.push(now);
 if(hits.length<6)return;
 hits=[];loose=true;
 if(!overlay.hidden)hideOverlay(true);
 if(reduced.matches||!steel){mechanism.classList.add('dent');setTimeout(()=>{mechanism.classList.remove('dent');loose=false},540);return}
 announce('Кнопка Home выскочила на пружине');
 mechanism.classList.add('popped');cap.getAnimations().forEach(a=>a.cancel());
 const g=steel;let px=0,py=0,vx=1080,vy=-1050,last=0,start=0,bounced=false,flipped=false;
 function helix(x,y,t){
 const length=Math.hypot(x,y);if(length<24)return;
 const U=x/length,V=y/length,h=length*.095*Math.sin(13*t)*Math.exp(-1.3*t),r=22+6*Math.cos(23*t)*Math.exp(-1.7*t);
 const track=new Path2D();track.moveTo(0,0);const sections=[];g.lineWidth=7;g.lineCap='round';g.lineJoin='round';
 let a=0,b=0;
 for(let i=1;i<=180;i++){
 const p=i/180,theta=p*2*Math.PI*9,forward=length*p+9*Math.sin(theta),across=r*Math.cos(theta)*Math.min(1,p*12,(1-p)*12)+4*h*p*(1-p);
 const c=forward*U-across*V,d=forward*V+across*U;
 const light=.5+.5*Math.sin(theta+.34);
 track.lineTo(c,d);sections.push([a,b,c,d,light]);a=c;b=d}g.strokeStyle='#101016ce';g.lineWidth=10;g.stroke(track);g.lineWidth=7;for(const [a,b,c,d,light] of sections){g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.strokeStyle=`hsl(220,7%,${21+68*light}%)`;g.stroke()
 }
 }
 function update(ms){
 if(!start)start=last=ms;const t=(ms-start)/1000;
 let remaining=Math.min(.09,(ms-last)/1000);last=ms;
 while(remaining>0){
 const dt=Math.min(.005,remaining);remaining-=dt;
 const targetX=t<1.38?188:0,targetY=t<1.38?15:0;
 const k=t<1.38?60:111,drag=t<1.38?4.7:8.7;
 vx+=((targetX-px)*k-drag*vx)*dt;vy+=((targetY-py)*k-drag*vy)*dt;
 px+=vx*dt;py+=vy*dt;
 if(py>46){py=46;vy=-Math.abs(vy)*.73;if(!bounced){bounced=true;feedback.haptic('hardware');sound()}}
 if(px>258){px=258;vx=-Math.abs(vx)*.84}
 }
 if(t>=1.42&&!flipped){flipped=true;feedback.haptic('tap')}
 const z=Math.min(1,Math.hypot(px,py)/80),scale=1+.22*z+.1*Math.sin(17*t)*z;
 g.clearRect(0,0,800,540);g.save();g.translate(400,385);
 helix(px,py,t);g.restore();
 cap.style.transform=`translate(${px/176*100}%,${py/178*100}%) rotate(${z*(28+24*Math.sin(t*7))}deg) perspective(250px) rotateY(${z*31*Math.sin(t*8)}deg) scale(${scale})`;
 if(t<2.64&&!document.hidden&&!reduced.matches){requestAnimationFrame(update);return}
 g.clearRect(0,0,800,540);cap.style.transform='';loose=false;mechanism.classList.remove('popped');if(!S.asleep&&!document.hidden)sound()
 }
 requestAnimationFrame(update)
}

let homeVibrated=false;root.addEventListener('hs4s:feedback',e=>{if(e.detail.pressed&&e.detail.key==='home'&&!S.off&&!S.booting&&root.dataset.intro!=='true'){sound();homeVibrated=(!navigator.userActivation||navigator.userActivation.hasBeenActive)&&feedback.haptic('hardware');stressHome();if(!loose&&!reduced.matches)cap.animate([{transform:'scale(1)'},{transform:'translateY(2px) scale(.91)',filter:'brightness(.6)',offset:.33},{transform:'scale(1.025)',offset:.75},{transform:'scale(1)'}],{duration:225,easing:'ease-out'});}});
function stopAnimations(){animations.splice(0).forEach(a=>a.cancel());}
function animate(el,frames,ms,extra={}){if(reduced.matches||!el?.animate)return Promise.resolve();const a=el.animate(frames,{duration:ms,easing:T.easeNavigation||'cubic-bezier(.22,.7,.18,1)',...extra});animations.push(a);return a.finished.catch(()=>{}).finally(()=>{animations=animations.filter(x=>x!==a);});}
// Orthographic puppet rig. Joint locations follow the STAY HIGH hand (TAKE23).
const stickers={atlas:'assets/342695300392.webp',mini:'assets/85f515f80802.webp',puppet:'assets/eefd194a7956.webp',high:'assets/9504f74dd322.webp',piano:'assets/8333b72efb1f.webp',wave:'assets/00522dd572b3.webp'};
let guiding=false;
const runnerArt=new Image(),waveArt=new Image(),beanie=new Image(),keysArt=new Image();
function warmGuide(){if(!runnerArt.src){keysArt.src='assets/51d5b4fb2bd2.png';beanie.src='assets/f4ac29797279.png';runnerArt.src=stickers.atlas;waveArt.src=stickers.mini}}
function prepareWalk(){
 guiding=true;const n=HL.pages.findIndex(a=>a.includes('gold'));homePage=Math.max(0,n);warmGuide()
}
function tip(v){
 if(!guiding)return;guiding=false;pref.set('piano-v2','1');
 if(reduced.matches||navigator.connection?.saveData)return;
 const focus=v.querySelector('[data-app=gold] .tile'),home=v.querySelector('.hs-home');
 if(!focus||!home)return;
 const layer=document.createElement('div');layer.className='prelude';
 layer.innerHTML=`<div class="night"></div><canvas width="640" height="960" aria-hidden="true"></canvas><div class="words" role="status">Привет, я HighSwag!</div>`;
 v.append(layer);layer.style.pointerEvents='auto';
 const canvas=layer.querySelector('canvas'),g=canvas.getContext('2d'),words=layer.querySelector('.words'),night=layer.firstElementChild;
 if(!g){layer.remove();return}night.className='introClay';v.prepend(night);
 const dock=home.querySelector('.hs-dock'),dots=home.querySelector('.page-dots');
 const apps=[...home.querySelectorAll('[data-home-list="p'+homePage+'"] .app,.hs-dock .app')];
 const rect=v.getBoundingClientRect();
 const flying=apps.map((app,i)=>{
 const tile=app.querySelector('.tile'),r=tile.getBoundingClientRect(),icon=tile.cloneNode(true),inDock=!!app.closest('.hs-dock');
 const x=(r.left+r.width/2-rect.left)/rect.width*100,y=(r.top+r.height/2-rect.top)/rect.height*150;
 icon.classList.add('parcel');if(inDock)icon.classList.add('dropIcon');icon.setAttribute('aria-hidden','true');icon.style.left=x+'%';icon.style.top=y/1.5+'%';
 layer.append(icon);app.style.opacity='0';
 return {app,icon,x,y,inDock,launch:inDock?.79+x*.0234:y>33?.53+x*.0234:.29+x*.0234,arrived:false}
 });
 let frame,ended=false,begin=null,second=false,elapsed=0;
 const ease=x=>x*x*(3-2*x),clamp=x=>Math.max(0,Math.min(1,x)),ramp=(x,l,h)=>ease(clamp((x-l)/(h-l)));
 const pi=Math.PI,s=Math.sin,co=Math.cos;
 const travel=t=>-11+126*clamp((t-.18)/3.18);
 const peak=t=>Math.abs(s((t-.22)*pi/.213));
 const parts=[[55,7,450,525],[1024,100,480,382],[97,535,397,485],[590,554,351,459]];
 function draw(n,x,y,w,r,px,py){
 const [l,t,b,h]=parts[n],height=h*w/b;
 g.save();g.translate(x,y);g.rotate(r);g.drawImage(runnerArt,l/1536*runnerArt.naturalWidth,t/1024*runnerArt.naturalHeight,b/1536*runnerArt.naturalWidth,h/1024*runnerArt.naturalHeight,-w*px,-height*py,w,height);g.restore()
 }
 function keyboard(t,x){
 if(!keysArt.naturalWidth)return;
 const step=100/12;
 g.save();g.fillStyle='#100c0c';g.fillRect(0,86,100,17.4);
 for(let i=0;i<12;i++){
 const local=i%4,src=[31,134,237,340][local],press=clamp(1-Math.abs(x-step*(i+.5))/6.9)*(1-.68*peak(t));
 const d=press*2.35;
 g.save();g.translate(step*i,87+d);g.beginPath();g.roundRect(.04,0,step-.08,17, [.3,.3,.85,.85]);g.clip();
 g.drawImage(keysArt,src,62,103,170,0,0,step,14.65);
 g.drawImage(keysArt,src+4,408,94,26,0,14.4,step,2.77);
 const dark=g.createLinearGradient(0,0,step,0);dark.addColorStop(0,'#1c130e4a');dark.addColorStop(.13,'#fff0');dark.addColorStop(.87,'#fff0');dark.addColorStop(1,'#24160955');g.fillStyle=dark;g.fillRect(0,0,step,17);g.restore()
 }
 for(let i=0;i<3;i++)g.drawImage(keysArt,29,18,415,48,100/3*i-.12,84,33.6,4.35);
 g.restore()
 }
 function actor(t,x){
 const phase=(t-.22)*pi/.213,leg=s(phase),lift=co(phase),hop=2.2*peak(t);
 const arm=s(phase*2+.45);
 g.save();g.fillStyle='#20140860';g.beginPath();g.ellipse(x,99,7-hop*.48,1.3,0,0,pi*2);g.fill();g.restore();
 g.save();g.translate(x,87.5-hop);g.scale(.073,.073);
 if(runnerArt.naturalWidth){
 draw(1,-22,-111,195,.25+.18*s(phase),.892,.228);
 for(const d of [1,-1])draw(d===1?2:3,d*16,-9-36*Math.max(0,d*lift),d===1?162:151,-d*leg*.77+.05,d===1?.277:.28,.109);
 g.save();g.rotate(.02+.082*arm);
 draw(0,0,0,231,0,.5,.92);
 if(beanie.naturalWidth){
 g.translate(-12,-183);g.rotate(-.18+.019*s(phase));g.drawImage(beanie,-86,-141,159,153)
 }
 g.restore();
 }else if(waveArt.naturalWidth)g.drawImage(waveArt,-135,-252,275,411);
 g.restore()
 }
 function finish(){
 if(ended)return;ended=true;cancelAnimationFrame(frame);
 for(const a of apps)a.style.removeProperty('opacity');
 dock.style.removeProperty('opacity');dots.style.removeProperty('opacity');v.classList.remove('settingUp');night.remove();layer.remove();
 v.removeEventListener('pointerdown',skip,true);v.removeEventListener('keydown',skip,true);v._skipSetup=null;
 }
 function skip(e){
  if(e.type==='keydown'&&!['Escape','Enter',' '].includes(e.key))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(e.type==='pointerdown'){
   try{v.setPointerCapture(e.pointerId)}catch{}
   const done=()=>{v.removeEventListener('click',cancelClick,true);v.removeEventListener('pointerdown',done,true)};
   const cancelClick=ev=>{done();if(ev.detail){ev.preventDefault();ev.stopImmediatePropagation()}};
   v.addEventListener('click',cancelClick,true);v.addEventListener('pointerdown',done,true);
  }
  finish()
 }
 v._stopFX=v._skipSetup=finish;
 v.addEventListener('pointerdown',skip,true);v.addEventListener('keydown',skip,true);
 v.classList.add('settingUp');dock.style.opacity=dots.style.opacity='0';
 const waitFrom=performance.now();
 function step(now){
 if(ended)return;
 if(begin===null&&![runnerArt,keysArt,beanie].every(a=>a.naturalWidth)){
   if(now-waitFrom>1900){finish();return}frame=requestAnimationFrame(step);return
 }if(!v.isConnected||reduced.matches){finish();return}
 elapsed+=Math.min(50,Math.max(0,now-(begin??now)));begin=now;const t=elapsed/1000;
 if(t>4.18){finish();return}
 g.setTransform(6.4,0,0,6.4,0,0);g.clearRect(0,0,100,150);
 const x=travel(t),scene=ramp(t,0,.42)*(1-ramp(t,3.32,4.14));
 night.style.opacity=scene;
 g.save();g.translate(0,66*(1-ramp(t,0,.43))+65*ramp(t,3.31,4.05));keyboard(t,x);actor(t,x);g.restore();
 if(!second&&t>=1.64){second=true;words.innerHTML='Жми на футболку и выбирай размер'}
 words.style.opacity=second?ramp(t,1.64,1.87)*(1-ramp(t,3.41,3.85)):ramp(t,.19,.53)*(1-ramp(t,1.38,1.64));
 words.style.transform='translateY('+((1-Number(words.style.opacity))*1.8)+'cqw)';
 dock.style.opacity=ramp(t,.94,1.41);dots.style.opacity=ramp(t,3.3,3.9);
 for(const item of flying){
 const {app,icon,inDock,launch}=item,age=t-launch;
 if(age<0||item.arrived)continue;
 const p=clamp(age/.49);
 if(p===1){
 item.arrived=true;icon.remove();app.style.opacity='1';
 app.animate([{transform:'scale(1.15,.84)'},{transform:'scale(.92,1.06)',offset:.52},{transform:'none'}],{duration:260,easing:'ease-out'});continue
 }
 const a=travel(launch)+6,b=75-peak(launch)*2;
 const u=1-(1-p)**2,xx=a+(item.x-a)*u+(inDock?1:-1)*s(pi*p)*3.3;
 const yy=b+(item.y-b)*(inDock?p*p:u)-s(pi*p)*(inDock?3:8);
 icon.style.opacity=clamp(p*8);
 icon.style.transform='translate3d('+((xx-item.x)*rect.width/100)+'px,'+((yy-item.y)*rect.height/150)+'px,0) translate(-50%,-50%) rotate('+((inDock?1:-1)*30*(1-u))+'deg) scale('+(.16+.84*u+.095*s(pi*p))+')';
 for(let i=0;i<4;i++){g.save();g.translate(xx+s(i*2)*p*13,yy+(inDock?-1:1)*p*(6+4*i));g.rotate(7*p+i);g.globalAlpha=s(p*pi);g.fillStyle=i%2?'#ffffdd':'#eebb58';g.fillRect(-.32,-.7,.64,1.4);g.restore()}
 }
 frame=requestAnimationFrame(step)
 }
 frame=requestAnimationFrame(step)
}

function liveWall(el){
 if(!['home','lock'].includes(el.dataset.view)||wallpaper!=='lucio'||reduced.matches)return;
 const c=document.createElement('canvas'),ctx=c.getContext('2d');if(!ctx)return;
 c.className='goldDust';c.width=640;c.height=960;c.setAttribute('aria-hidden','true');el.append(c);
 const flakes=Array.from({length:24},(_,i)=>({x:((i*547.4)%698)-28,y:(i*173.6)%1040,z:1+(i%7)*.18,t:i*1.78}));
 const prior=el._stopFX;let raf=0,stamp=0;
 function flare(x,y,size){
 ctx.save();ctx.translate(x,y);ctx.rotate(.31);ctx.fillStyle='#ffefc2';ctx.shadowColor='#ffad26';ctx.shadowBlur=6;
 ctx.beginPath();ctx.moveTo(-size,0);ctx.quadraticCurveTo(0,-1,0,-size*1.35);ctx.quadraticCurveTo(1,-1,size,0);ctx.quadraticCurveTo(1,1,0,size*1.35);ctx.quadraticCurveTo(-1,1,-size,0);ctx.fill();ctx.restore()
 }
 function paint(now){
 if(!el.isConnected||reduced.matches)return;
 raf=requestAnimationFrame(paint);
 if(now-stamp<14||el.classList.contains('settingUp')||panel||el.inert||S.asleep||S.off||document.hidden)return;stamp=now;
 ctx.clearRect(0,0,640,960);const t=now*.001;
 for(const f of flakes){
 const y=(f.y+26*t*f.z)%1050-46,x=f.x+42*Math.sin(f.t+t*.85)+y*.03;
 if(x>210&&x<482&&y>408&&y<655)continue;
 const flip=Math.sin(t*2.7+f.t);
 ctx.save();ctx.translate(x,y);ctx.rotate(.72*Math.sin(t+f.t)+f.t);ctx.scale(f.z,Math.max(.06,Math.abs(flip))*f.z);ctx.globalAlpha=.66;ctx.fillStyle=flip>.7?'#fff5b4':flip>.25?'#ecc06a':'#ab7222';ctx.fillRect(-2,-5,4,10);ctx.fillStyle='#fffa';ctx.fillRect(-2,-5,1,10);ctx.restore()
 }
 for(const [x,y,a,l] of [[325,576,0,16],[376,597,.22,14],[143,682,1.8,20],[412,490,3.8,13],[328,465,4.1,14],[86,754,5,14]]){
 const k=(t+6-a)%6;if(k<.63)flare(x,y,l*Math.sin(Math.PI*k/.63))}
 }
 raf=requestAnimationFrame(paint);el._stopFX=()=>{prior?.();cancelAnimationFrame(raf)}
}
function swipeUp(el){
 let d=null,dist=0;
 const clear=()=>{el.querySelector('.lock-clock').style.scale='';el.style.removeProperty('--lift');el.style.removeProperty('--fade')};
 el.addEventListener('pointerdown',e=>{if(e.isPrimary&&e.button===0&&!el.inert){d={x:e.clientX,y:e.clientY,t:performance.now(),id:e.pointerId};dist=0}});
 el.addEventListener('pointermove',e=>{
 if(e.pointerId!==d?.id)return;
 dist=Math.max(0,d.y-e.clientY,e.clientX-d.x);
 if(dist>6){el.setPointerCapture(e.pointerId);if(!reduced.matches){el.style.setProperty('--lift',-dist*.66+'px');el.querySelector('.lock-clock').style.scale=(1+Math.min(.13,dist/el.clientHeight*.31))+' '+(1-Math.min(.28,dist/el.clientHeight*.46));el.style.setProperty('--fade',Math.max(.03,1-dist/el.clientHeight*2.35))}}
 });
 el.addEventListener('pointercancel',()=>{d=null;clear()});
 el.addEventListener('pointerup',e=>{
 if(e.pointerId!==d?.id)return;
 const fast=performance.now()-d.t<360;d=null;
 if(dist>el.clientHeight*(fast?.08:.18)){unlock()}else clear()
 })
}

function reactSticker(el,key){
 if(reduced.matches||!el||!el.isConnected)return;
 el.querySelector('.moment')?.remove();
 const img=new Image();img.className='moment '+key;img.alt='';img.src=stickers[key];el.append(img);
 const a=img.animate([{transform:'translateY(12px) scale(.5)',opacity:0},{transform:'translateY(-2px) scale(1.05)',opacity:1,offset:.16},{transform:'none',opacity:1,offset:.75},{transform:'translateY(-8px)',opacity:0}],{duration:1380,easing:'ease-out'});a.finished.then(()=>img.remove(),()=>img.remove());
}

// No customer data is persisted. Keep the draft in this page only.
const draft={name:'',phone:'',email:'',method:'point',city:'',address:'',point:null};
const points=[
 ['MSK285','Москва','Ярославское шоссе, 116, стр. 3'],
 ['MSK2632','Москва','б-р Академика Ландау, 1'],
 ['SPB505','Санкт-Петербург','ул. Марата, 8'],
 ['SPB1265','Санкт-Петербург','1-я линия Васильевского острова, 34'],
 ['KZN92','Казань','пр-т Победы, 194']
];
function deliveryLabel(){return draft.point?draft.point.slice(1).join(', '):'Выбрать пункт выдачи'}
function fields(key,hint,type,auto,required=true){
 return `<label class="entry"><input autocomplete="${auto}" type="${type}" name="${key}" placeholder="${hint}" aria-label="${hint}" maxlength="${key==='phone'?22:120}" value="${E(draft[key])}" ${required?'required':''}></label>`
}

const checkoutAPI=window.HS_ENABLE_API===true;
let lastAttempt=null;
function checkoutKey(order){
 const signature=JSON.stringify(order);
 if(lastAttempt?.signature===signature)return lastAttempt.id;
 const id=crypto.randomUUID?.()||'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>
  (+c^(crypto.getRandomValues(new Uint8Array(1))[0]&(15>>(+c/4)))).toString(16));
 lastAttempt={signature,id};return id;
}
async function shopRequest(route,body,controller){
 if(!checkoutAPI||!/^https?:$/.test(location.protocol))throw new Error();
 const timer=setTimeout(()=>controller.abort(),20000);
 try{
  const response=await fetch(new URL('/api/'+route,location.origin),{
   signal:controller.signal,mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'no-store',
   ...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
  });
  const result=await response.json();
  if(typeof result?.error==='string')throw {userMessage:result.error.slice(0,200)};
  if(!response.ok||!result)throw new Error();
  return result;
 }finally{clearTimeout(timer)}
}
function checkoutUI(id,m,sz){
 return status()+nav('Оформление',id)+`<form class="purchase" novalidate>
 <div class="body checkout"><div class="lineItem"><div class="selectedTee">${photo(id)}<span><b>${m.title}</b><small>Размер ${sz}</small></span></div>
 <div class="qty"><button type="button" data-step="-1" aria-label="Уменьшить" ${quantity===1?'disabled':''}>−</button><output>${quantity}</output><button type="button" data-step="1" aria-label="Увеличить" ${quantity>=99?'disabled':''}>+</button></div></div>
 <h3>Получатель</h3><div class="inputs">${fields('name','Имя и фамилия','text','name')}${fields('phone','Телефон','tel','tel')}${fields('email','Эл. почта для чека','email','email')}</div>
 <h3>Доставка</h3><div class="methods" role="group" aria-label="Доставка"><button type="button" data-method="point" aria-pressed="${draft.method==='point'}">Пункт СДЭК</button><button type="button" data-method="door" aria-pressed="${draft.method==='door'}">Курьер</button></div>
 <div class="inputs address" ${draft.method==='door'?'':'hidden'}>${fields('city','Город','text','address-level2')}${fields('address','Улица, дом, квартира','text','street-address')}</div>
 <button class="choosePoint" type="button" ${draft.method==='point'?'':'hidden'}><span>${E(deliveryLabel())}</span><i>›</i></button></div>
 <div class="shopFoot buybar"><div class="note" role="status">${checkoutAPI?"Рассчитаем доставку и покажем итог":"Демо · без оплаты и отправки данных"}</div><button type="submit" class="next">${checkoutAPI?'Рассчитать':'Купить'} <span aria-hidden="true">→</span></button></div></form>
 <div class="pointPicker" role="dialog" aria-modal="true" aria-label="Пункт СДЭК" hidden><div class="pointTop"><small>Свайп вправо</small><b>Пункт СДЭК</b></div>
 <div class="lookup"><input type="search" aria-label="Город или улица" placeholder="Город или улица" autocomplete="off"></div><div class="choices"></div>
 <p>Показаны примеры для Москвы, Петербурга и Казани.</p></div>
 <div class="confirmation" hidden><div role="dialog" aria-modal="true" aria-label="Проверка заказа"><div class="billTop"><h3>Проверь заказ</h3><button data-edit type="button" class="editBill">Изменить</button></div><p class="summaryText"></p><p class="notice" role="status"></p><button class="payNote" type="button" aria-label="К оплате"><i aria-hidden="true" style="background-image:url('${material.f54}')"></i><strong>К оплате</strong>${moldIcon('next')}</button></div></div>`
}
function bindCheckout(el){
 const q=s=>el.querySelector(s),form=q('form'),bar=q('.note'),picker=q('.pointPicker'),find=q('input[type=search]'),confirm=q('.confirmation'),target=q('.choosePoint'),hint=bar.textContent;

 const next=q('.next'),choices=q('.choices');
 let cityCall,quoteCall,paymentCall,cityTimer,offices=[],street,totals;
 function stopSearch(){clearTimeout(cityTimer);cityCall?.abort();cityCall=null}
 function stopQuote(){
  if(!quoteCall)return;
  quoteCall.abort();quoteCall=null;next.disabled=false;bar.textContent=hint;
 }
 function listOffices(){
  const norm=s=>s.toLowerCase().replace(/ё/g,'е').trim();
  const filter=norm(street.value),matches=offices.filter(p=>norm(p.join(' ')).includes(filter));
  let cursor=0;
  function more(){
   const nodes=document.createDocumentFragment(),end=Math.min(cursor+48,matches.length);
   for(;cursor<end;cursor++){
    const p=matches[cursor],b=document.createElement('button'),small=document.createElement('small');
    b.type='button';b.dataset.code=p[0];b.setAttribute('aria-pressed',String(draft.point?.[0]===p[0]));
    small.textContent=p[1]+' · '+p[0];b.append(small,p[2]);nodes.append(b);
   }
   if(cursor<matches.length){
    const show=document.createElement('button');show.type='button';show.textContent='Ещё пункты';
    show.onclick=()=>{show.remove();more()};nodes.append(show);
   }
   choices.append(nodes);
  }
  choices.replaceChildren();choices.scrollTop=0;more();
  if(!matches.length)choices.textContent=offices.length?'Измени улицу или код пункта.':'Пунктов в этом городе не найдено.';
 }
 function searchCity(immediate=false){
  stopSearch();offices=[];street.value='';street.disabled=true;
  const city=find.value.trim();
  if(city.length<2){choices.textContent='Введи город для поиска.';return}
  choices.textContent='Ищем пункты СДЭК…';
  cityTimer=setTimeout(async()=>{
   const request=cityCall=new AbortController();
   try{
    const data=await shopRequest('points?city='+encodeURIComponent(city),null,request);
    if(request!==cityCall)return;
    offices=data.points.filter(p=>[p?.code,p?.city,p?.address].every(v=>typeof v==='string'&&v.trim())).map(p=>[p.code,p.city,p.address]);
    street.disabled=!offices.length;listOffices();
   }catch(error){
    if(request===cityCall)choices.textContent=error.userMessage||'Не удалось найти пункты. Нажми «Найти» ещё раз.';
   }
  },immediate?0:380);
 }
 if(checkoutAPI){
  el.classList.add('orderAPI');
  picker.querySelector('.pointTop small').outerHTML='<button data-closepoints type="button">Назад</button>';
  picker.querySelector('p').remove();
  find.placeholder='Город';find.setAttribute('aria-label','Город');find.maxLength=80;
  find.insertAdjacentHTML('afterend','<button class="cityGo" type="button">Найти</button><input type="search" aria-label="Улица или код пункта" placeholder="Улица или код пункта" maxlength="100" autocomplete="off">');
  street=q('.cityGo').nextElementSibling;street.oninput=listOffices;
  q('.cityGo').onclick=()=>searchCity(true);
  find.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();searchCity(true)}};
  choices.setAttribute('aria-live','polite');
  totals=document.createElement('div');totals.className='orderTotals';q('.summaryText').after(totals);
 }
 const rub=checkoutAPI&&new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',minimumFractionDigits:0,maximumFractionDigits:2});
 function showQuote(price,order){
  const {unit,shipping,total,days,mode}=price;
  if(![unit,shipping,total].every(n=>Number.isSafeInteger(n)&&n>=0)||!unit||total!==unit*order.quantity+shipping||
     typeof days!=='string'||!['test','live'].includes(mode))throw new Error();
  const money=n=>rub.format(n/100);
  totals.replaceChildren();
  for(const [label,cost] of [['Товар · '+order.quantity+' × '+money(unit),total-shipping],['Доставка'+(days?' · '+days:''),shipping],['Итого',total]]){
   const row=document.createElement('div'),sum=document.createElement('b');
   sum.textContent=money(cost);row.append(label,sum);totals.append(row);
  }
  q('.billTop h3').textContent=mode==='test'?'Тестовый заказ':'Проверь заказ';
  note.textContent=mode==='test'?'Тестовая оплата · без списания':'Оплата через ЮKassa';
  ticket.setAttribute('aria-label',note.textContent+' · '+money(total));
  order.mode=mode;order.expected_total=total;order.request_id=checkoutKey(order);
 }
 function clear(){stopQuote();bar.textContent=hint;bar.classList.remove('invalid');el.querySelectorAll('[aria-invalid]').forEach(x=>x.removeAttribute('aria-invalid'))}
 function method(key){
 draft.method=key;q('.address').hidden=key!=='door';target.hidden=key!=='point';
 el.querySelectorAll('[data-method]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.method===key)));
 q('.address').querySelectorAll('input').forEach(x=>x.disabled=key!=='door');
 }
 function showList(){
 const match=s=>s.toLowerCase().replace(/ё/g,'е').replace(/спб/g,'санктпетербург').replace(/мск/g,'москва').replace(/[^\p{L}\d]/gu,'');
 const list=points.filter(p=>match(p.join(' ')).includes(match(find.value)));
 q('.choices').innerHTML=list.map(p=>`<button data-code="${p[0]}" aria-pressed="${draft.point===p}"><small>${p[1]} · ${p[0]}</small>${p[2]}</button>`).join('')||'<p>Такого адреса нет в демосписке.</p>';
 }
 let pending=null,locked=false,stamp=0,rafPay=0;
 const ticket=q('.payNote'),grin=q('.payNote i'),note=q('.notice'),review=q('.summaryText'),edit=q('.editBill'),sprite=new Image();
 if(!navigator.connection?.saveData){const warmNote=new Image();warmNote.src=material.s54}
 function paintBill(k){
  if(sprite.naturalWidth)grin.style.backgroundPosition=((k%5)*25)+'% '+(Math.floor(k/5)*25)+'%'
 }
 function preparePay(order){
  pending=order;locked=false;cancelAnimationFrame(rafPay);stamp++;
  if(!sprite.src){
   sprite.onload=()=>{grin.style.backgroundImage='url("'+sprite.src+'")';grin.style.backgroundSize='500% 500%';paintBill(0)};
   sprite.src=material.s54
  }
  paintBill(0);
  confirm.classList.remove('paidDemo','inFlight');edit.disabled=false;edit.textContent='Изменить';ticket.disabled=false;ticket.hidden=false;
  if(!checkoutAPI)note.textContent='Демо · деньги не спишутся';
 }
 function abortBill(){stopSearch();stopQuote();paymentCall?.abort();if(checkoutAPI){picker.hidden=confirm.hidden=true;form.inert=false}stamp++;pending=null;locked=false;cancelAnimationFrame(rafPay);confirm.classList.remove('inFlight')}
 el._stopFX=abortBill;
 ticket.onclick=()=>{
  if(locked||!pending||confirm.hidden||currentView!==el||el.inert||S.asleep)return;
  const serial=++stamp,started=performance.now();locked=true;ticket.disabled=true;edit.disabled=true;confirm.classList.add('inFlight');
  const valid=()=>serial===stamp&&el.isConnected&&currentView===el&&!S.asleep&&!S.off&&!document.hidden&&!panel&&overlay.hidden;
  function recover(msg){note.textContent=msg;locked=false;ticket.disabled=false;edit.disabled=false;confirm.classList.remove('inFlight');paintBill(0)}
  async function deliver(){
   if(!valid()){recover('Нажми ещё раз, чтобы продолжить.');return}
   if(!checkoutAPI){
    confirm.classList.remove('inFlight');confirm.classList.add('paidDemo');
    ticket.hidden=true;edit.disabled=false;edit.textContent='К заказу';locked=false;
    note.textContent='Демо завершено. Заказ не отправлен, списания не было.';edit.focus({preventScroll:true});return
   }
   note.textContent='Открываем оплату…';
   try{
    paymentCall=new AbortController();
    const result=await shopRequest('checkout',pending,paymentCall);
    if(serial!==stamp)return;
    if(!valid())return recover('Нажми ещё раз, чтобы продолжить.');
    const url=new URL(result.url);
    if(url.protocol!=='https:'||url.port||url.username||url.password||!['yoomoney.ru','yookassa.ru'].includes(url.hostname))throw new Error();
    location.assign(url.href);
   }catch(error){if(serial===stamp)recover(error.userMessage||'Оплата не открылась. Попробуй ещё раз.')}
  }
  function frame(t){
   if(!valid()){if(serial===stamp)recover('Нажми ещё раз, чтобы продолжить.');return}
   const u=Math.max(0,Math.min(1,(t-started)/880));paintBill(Math.floor(24*u));
   if(u===1){deliver();return}rafPay=requestAnimationFrame(frame)
  }
  if(reduced.matches)deliver();else rafPay=requestAnimationFrame(frame)
 };


 function close(){if(locked)return true;if(!picker.hidden){stopSearch();picker.hidden=true;form.inert=false;target.focus({preventScroll:true});return true}
 if(!confirm.hidden){abortBill();confirm.hidden=true;form.inert=false;q('.next').focus({preventScroll:true});return true}return false}
 el._dismiss=close;method(draft.method);
 el.addEventListener('focusin',e=>{if(e.target.matches('input'))setTimeout(()=>{if(e.target===document.activeElement)e.target.scrollIntoView({block:'nearest'})},140)});
 form.addEventListener('input',e=>{if(e.target.name)draft[e.target.name]=e.target.value;clear()});
 find.oninput=checkoutAPI?()=>searchCity():showList;
 el.addEventListener('click',e=>{
 const b=e.target.closest('button');
 if(e.target===confirm||b?.hasAttribute('data-edit')||b?.hasAttribute('data-closepoints')){close();return}
 if(!b||el.inert)return;
 if(b.dataset.step){stopQuote();quantity=Math.min(99,Math.max(1,quantity+Number(b.dataset.step)));q('output').textContent=quantity;q('[data-step="-1"]').disabled=quantity===1;q('[data-step="1"]').disabled=quantity===99}
 if(b.dataset.method){clear();method(b.dataset.method);const area=q('.checkout');area.scrollTop=area.scrollHeight}
 if(b===target){clear();
 if(checkoutAPI){find.value=draft.point?.[1]||draft.city||'Москва';searchCity(true)}else{find.value='';showList()}form.inert=true;picker.hidden=false;animate(picker,[{transform:'translateX(100%)'},{transform:'none'}],230);picker.tabIndex=-1;picker.focus({preventScroll:true})}
 if(b.dataset.code){const chosen=(checkoutAPI?offices:points).find(p=>p[0]===b.dataset.code);if(!chosen)return;draft.point=chosen;target.querySelector('span').textContent=deliveryLabel();close();q('.checkout').scrollTop=q('.checkout').scrollHeight}
 });
 form.onsubmit=async e=>{
 e.preventDefault();if(quoteCall||form.inert||el.inert)return;clear();
 const error=(field,msg)=>{const input=field==='point'?target:form.elements.namedItem(field);bar.classList.add('invalid');bar.textContent=msg;input.setAttribute('aria-invalid','true');input.focus({preventScroll:true});input.scrollIntoView({block:'nearest'})};
 for(const x of form.querySelectorAll('input'))draft[x.name]=x.value.trim();
 if(!/^\p{L}[\p{L}.'’\-]*\s+\p{L}[\p{L}\s.'’\-]*$/u.test(draft.name))return error('name','Укажи имя и фамилию');
 if(!/^\+?[\d ()-]+$/.test(draft.phone)||!/^\d{10,15}$/.test(draft.phone.replace(/\D/g,'')))return error('phone','Проверь номер телефона');
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(draft.email)||!form.elements.email.validity.valid)return error('email','Укажи почту для чека');
 if(draft.method==='point'&&!draft.point)return error('point','Выбери пункт СДЭК');
 if(draft.method==='door'){
 if(!/\p{L}/u.test(draft.city)||draft.city.length<2)return error('city','Укажи город');
 if(!/\p{L}/u.test(draft.address)||!/\d/.test(draft.address))return error('address','Укажи улицу и номер дома')}
 const item=inventory[product];
 const order={sku:item.sku,size:sizeOf(product),quantity,recipient:{name:draft.name,phone:draft.phone,email:draft.email},delivery:draft.method==='point'?{type:'pickup',code:draft.point[0]}:{type:'courier',city:draft.city,address:draft.address}};
 if(checkoutAPI){
  const request=quoteCall=new AbortController();
  const {sku,size,quantity:count,delivery}=order;
  bar.textContent='Рассчитываем доставку…';next.disabled=true;
  try{
   const price=await shopRequest('quote',{sku,size,quantity:count,
    delivery:delivery.type==='pickup'?delivery:{type:'courier',city:delivery.city}},request);
   if(request!==quoteCall||!el.isConnected||currentView!==el||el.inert||S.asleep||S.off)return;
   showQuote(price,order);
  }catch(error){
   if(request===quoteCall){bar.classList.add('invalid');bar.textContent=error.userMessage||'Не удалось рассчитать доставку. Повтори попытку.'}
   return
  }finally{if(request===quoteCall){next.disabled=false;quoteCall=null;if(!bar.classList.contains('invalid'))bar.textContent=hint}}
 }
 preparePay(order);
 q('.summaryText').textContent=[item.title+' · '+order.size+' · '+quantity+' шт.',draft.name,draft.phone,draft.email,draft.method==='point'?'СДЭК · '+deliveryLabel():'Курьер · '+draft.city+', '+draft.address].join('\n');
 form.inert=true;confirm.hidden=false;confirm.tabIndex=-1;confirm.focus({preventScroll:true});
 };
}


const inventory={
 gold:{title:'MIDAS',color:'Чёрный',sku:'SH-12',desc:'Рука с перстнями',image:'assets/86fb13295e20.jpg'},
 tee:{title:'MASQUE',color:'Чёрный',sku:'SH-83',desc:'Три маски',image:'assets/7d4aececfc26.jpg'}
};
let product='gold',detail=0,quantity=1;
const sizes=['S','M','L','XL','XXL'];
function sizeOf(k){const v=pref.get('size-'+k,'');return sizes.includes(v)?v:''}
function photo(k){return `<span class="printFrame ${k}"><img draggable="false" alt="Футболка ${inventory[k].title}" src="${inventory[k].image}"></span>`}
function shopUI(route){
 const id=route==='order'?product:route,m=inventory[id],sz=sizeOf(id);
 if(route==='order')return checkoutUI(id,m,sz);
 return status()+`<header class="titleLine"><h2 tabindex="-1">${m.title}</h2><span class="frameIndex" aria-live="polite"></span><button type="button" class="echo" data-echo hidden><i><u></u><u></u><u></u><u></u></i><span></span></button></header>
 <div class="look" role="group" tabindex="0" aria-label="Фото футболки. Листай влево, коснись для увеличения, смахни вверх для деталей.">
 <div class="reel"><div class="cut showroom"><span class="printFrame clayFit ${id==='tee'?'masks':''}"><img draggable="false" alt="Пластилиновая футболка" src="assets/277ee24a71a5.webp"><canvas width="590" height="590"></canvas></span></div><div class="cut"><span class="campaignWrap">${modelPhoto(id)}</span></div><div class="cut natural">${photo(id)}</div><div class="cut closeup">${photo(id)}</div></div>
 <div class="spec" hidden><div><h3>${m.title}</h3><dl><div><dt>Цвет</dt><dd>${m.color}</dd></div><div><dt>Принт</dt><dd>${m.desc}</dd></div><div><dt>Артикул</dt><dd>${m.sku}</dd></div></dl><small>Смахни вниз, чтобы вернуться</small></div></div></div>
 ${sizeCard(id)}<div class="tailor"><div class="fitting"><p class="sizeText">Выбери размер</p><button class="askSize" type="button" aria-expanded="false"><svg viewBox="0 0 34 18" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="1.5" y="1.5" width="31" height="15" rx="3"/><path d="M7 2v5m5-5v8m5-8v5m5-5v8m5-8v5"/></svg>Замеры</button></div>
 <div class="measure" role="group" aria-label="Размер футболки" style="--at:${sizes.indexOf(sz)}">${sizes.map(n=>`<button aria-label="${n}" data-size="${n}" aria-pressed="${n===sz}">${n}</button>`).join('')}</div></div>`
}
function bindStudio(el,id,from){
 const echo=el.querySelector('[data-echo]');echo.onclick=toggleSong;updateDock(el);
 if(product!==id){product=id;quantity=1;detail=0}
 if(from!=='order')detail=0;
 const q=s=>el.querySelector(s),look=q('.look'),rail=q('.reel'),sizing=q('.measure'),card=q('.spec'),count=q('.frameIndex'),caption=q('.sizeText'),buttons=[...sizing.children];
 let zoom=1,tx=0,ty=0,mode='',start=null,held=new Map(),moving=false,active=sizes.indexOf(sizeOf(id)),timer,tipTime;
 const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
 const width=()=>look.getBoundingClientRect().width;
 const scene=()=>rail.children[detail].querySelector('.printFrame');
 function render(shift=0,still=false){
 rail.style.transition=still||reduced.matches?'none':'transform .34s cubic-bezier(.2,.82,.22,1)';
 rail.style.transform=`translate3d(calc(${-100*detail}% + ${shift}px),0,0)`;
 count.dataset.number=(detail+1)+' / 4';count.textContent=['Футболка',id==='gold'?'Москва':'LAN','Фото','Принт'][detail]+'   '+(detail+1)+' / 4';
 for(let i=0;i<4;i++)rail.children[i].classList.toggle('onstage',i===detail);
 }
 function focus(scale,x,y,instant=false){
 const pic=scene(),next=clamp(scale,1,3.8);
 zoom=next;
 el.classList.toggle('magnify',zoom>1);
 const maxX=width()*(zoom-1)/2,maxY=Math.max(0,(width()*zoom-look.getBoundingClientRect().height)/2);
 tx=clamp(x,-maxX,maxX);ty=clamp(y,-maxY,maxY);
 pic.style.transition=instant||reduced.matches?'none':'transform .27s cubic-bezier(.2,.8,.25,1)';
 pic.style.transform=`translate3d(${tx}px,${ty}px,0) scale(${zoom})`;
 }
 function flip(d){focus(1,0,0,true);detail=clamp(detail+(d?1:-1),0,3);render()}
 function info(show){
 card.hidden=!show;look.setAttribute('aria-label',show?'Смахни вниз для возврата к фото':'Листай влево для просмотра принта, смахни вверх для деталей');
 if(show&&!reduced.matches)card.firstElementChild.animate([{transform:'translateY(100%)'},{transform:'none'}],{duration:245,easing:'ease-out'})
 }
 el._dismiss=()=>{if(!grid.hidden){chart(false);return true}if(!card.hidden){info(false);return true}if(zoom>1){focus(1,0,0);return true}return false};
 const cloth=dressPhysics(el,look,id),grid=q('.gridSize'),ask=q('.askSize');
 function chart(open){
 grid.hidden=!open;ask.setAttribute('aria-expanded',String(open));look.inert=open;q('.tailor').inert=open;
 if(open){clearTimeout(timer);q('[data-hide-grid]').focus({preventScroll:true});if(!reduced.matches)grid.animate([{transform:'translateY(60%)',opacity:.1},{transform:'none',opacity:1}],{duration:270,easing:'ease-out'})}
 else ask.focus({preventScroll:true})
 }
 ask.onclick=()=>chart(true);q('[data-hide-grid]').onclick=()=>chart(false);
 grid.querySelectorAll('[data-chart]').forEach(row=>row.onclick=()=>{if(grid.hidden)return;chart(false);choose(+row.dataset.chart)});let downGrid;grid.onpointerdown=e=>{downGrid=[e.clientX,e.clientY]};grid.onpointerup=e=>{if(downGrid&&(e.clientX-downGrid[0]>35||e.clientY-downGrid[1]>40))chart(false);downGrid=null};
 const pair=()=>{const [a,b]=[...held.values()];return [Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),(a.x+b.x)/2,(a.y+b.y)/2]};
 const reset=()=>{if(mode==='exit')cash.finish(false);cloth.release();held.clear();mode='';start=null;render();el.style.transform='';rail.style.opacity=''};
 look.addEventListener('pointerdown',e=>{
 if(e.button!==0||el.inert||held.size>=2)return;
 const x=e.clientX,y=e.clientY;held.set(e.pointerId,{x,y});look.setPointerCapture(e.pointerId);
 if(held.size===2){cash.finish(false);cloth.release();mode='pinch';start={pair:pair(),zoom,tx,ty};return}
 start={x,y,t:performance.now(),tx,ty};mode='pending';if(detail===0&&card.hidden&&zoom===1)cloth.push(x,y);
 });
 look.addEventListener('pointermove',e=>{
 if(!held.has(e.pointerId)||!start)return;
 held.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(mode==='pinch'){
 if(held.size!==2)return;const [d,x,y]=pair(),[ref,a,b]=start.pair;
 const r=look.getBoundingClientRect(),scale=clamp(start.zoom*d/ref,1,3.8),ratio=scale/start.zoom;
 focus(scale,(x-a)+start.tx*ratio+(a-r.left-r.width/2)*(1-ratio),(y-b)+start.ty*ratio+(b-r.top-r.height/2)*(1-ratio),true);return
 }
 const x=e.clientX-start.x,y=e.clientY-start.y;
 if(mode==='pending'){
 if(Math.hypot(x,y)<6)return;
 mode=!card.hidden?'sheet':zoom>1?'pan':Math.abs(x)>Math.abs(y)?(x>0&&!detail?'exit':'slide'):y>0?'exitY':'spec'
 }
 if(mode==='pan'){focus(zoom,start.tx+x,start.ty+y,true);return}
 if(reduced.matches)return;
 if(mode==='exit')cash.drag(x);if(mode==='slide')render(x<0&&detail===3?x*.16:x,true);
 if(mode==='exit'||mode==='exitY')el.style.transform=stretch(mode==='exit'?x:0,mode==='exitY'?y:0,el);
 if(mode==='spec')rail.style.opacity=String(1-Math.min(.45,Math.abs(y)/width()))
 });
 function end(e){
 if(!held.delete(e.pointerId)||!start)return;cloth.release();
 if(mode==='pinch'){if(held.size)return;if(zoom<1.09)focus(1,0,0);reset();return}
 const x=e.clientX-start.x,y=e.clientY-start.y,age=performance.now()-start.t;
 const min=age<325?19:width()*.19;
 if(mode==='pending'){
 if(!card.hidden)info(false);
 else if(zoom>1)focus(1,0,0);else if(detail===0)feedback.haptic('tap');
 else{const r=look.getBoundingClientRect();focus(2.05,(r.left+r.width/2-e.clientX)*1.05,(r.top+r.height/2-e.clientY)*1.05)}
 }else if(mode==='slide'&&Math.abs(x)>min)detail=clamp(detail+(x<0?1:-1),0,3);
 else if(mode==='spec'&&y< -min)info(true);
 else if(mode==='sheet'&&(y>min||x>min))info(false);
 else if(mode==='exit'&&x>min||mode==='exitY'&&y>min){if(mode==='exit')cash.finish(true);goBack('home');return}
 reset()
 }
 look.addEventListener('pointerup',end);look.addEventListener('pointercancel',reset);
 look.addEventListener('lostpointercapture',e=>{if(held.has(e.pointerId))reset()});
 look.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft')flip(e.key==='ArrowRight');if(e.key==='ArrowUp')info(true);if(e.key==='ArrowDown')el._dismiss();if([' ','Enter'].includes(e.key))focus(zoom>1?1:2.1,0,0)});
 const indent=capPress(sizing,buttons);if(active!==-1){indent(active);caption.textContent='Размер '+sizes[active]}function highlight(i,drag){
 if(i===active&&(!drag||sizing.classList.contains("choosing")))return;active=i;sizing.style.setProperty('--at',i);sizing.classList.toggle('choosing',drag);
 buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));if(drag){caption.textContent='Размер '+sizes[i];feedback.haptic()}
 }
 const indexAt=x=>{const r=sizing.getBoundingClientRect();return clamp(Math.floor((x-r.left)/r.width*5),0,4)};
 function undo(){indent(-1);moving=false;const old=sizes.indexOf(sizeOf(id));caption.textContent=old===-1?'Выбери размер':'Размер '+sizes[old];sizing.classList.remove('choosing');highlight(old,false);indent(old)}
 function choose(i){
 if(el.inert||currentView!==el||!overlay.hidden||S.asleep||S.off)return;
 clearTimeout(timer);indent(i);highlight(i,true);pref.set('size-'+id,sizes[i]);announce('Размер '+sizes[i]);
 caption.textContent='Размер '+sizes[i];sizing.classList.add('choosing');
 timer=setTimeout(()=>{if(el===currentView&&!panel&&overlay.hidden&&!S.asleep&&!S.off)transition('order','push')},reduced.matches?0:365)
 }
 sizing.addEventListener('pointerdown',e=>{if(e.button!==0||!e.isPrimary||el.inert)return;moving=true;sizing.setPointerCapture(e.pointerId);indent(indexAt(e.clientX),e);highlight(indexAt(e.clientX),true)});
 sizing.addEventListener('pointermove',e=>{if(!moving||!e.isPrimary)return;const r=sizing.getBoundingClientRect();if(e.clientY<r.top-25||e.clientY>r.bottom+20){undo();return}indent(indexAt(e.clientX),e);highlight(indexAt(e.clientX),true)});
 sizing.addEventListener('pointerup',e=>{if(!moving||!e.isPrimary)return;moving=false;choose(indexAt(e.clientX))});
 sizing.addEventListener('pointercancel',undo);
 sizing.addEventListener('click',e=>{const b=e.target.closest('[data-size]');if(e.detail===0&&b)choose(buttons.indexOf(b))});
 el._stopFX=()=>{cloth.stop();cash.finish(false);clearTimeout(timer);clearTimeout(tipTime);held.clear()};
 render(0,true);

}

function stretch(x,y,node){
 const u=Math.tanh(x/node.clientWidth)*.095,v=Math.tanh(y/node.clientHeight)*.075;
 return `translate3d(${u*48}%,${v*48}%,0) scale(${1+Math.abs(u)},${1+Math.abs(v)})`
}
function goBack(to){if(to==='home')transition('home','home');else transition(to,'back')}
function mountKeys(){
 document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&currentView?._dismiss?.()){e.stopPropagation();e.preventDefault();return}
 if(e.key==='Escape'&&!root.contains(e.target)&&overlay.hidden&&!S.asleep&&!S.off&&!['lock','home'].includes(S.route))goBack(currentView.querySelector('[data-parent]')?.dataset.parent||'home');
 if(e.key==='ArrowLeft'&&S.route==='order'&&!e.target.closest('input')&&!currentView._dismiss?.())goBack(product);
 if(S.route==='lock'&&['ArrowUp','ArrowRight'].includes(e.key)&&!S.asleep)unlock();
 },true);
}
function bindIOS(el,route,previousShop){
 if(el._iosBound)return;el._iosBound=true;
 if(extraBinds[route])extraBinds[route](el);
if(route==='ig'){bindSocial(el);return}
 if(route==='lock'){swipeUp(el);return}

 let down=null,drag='',dx=0,startTime=0;
 if(inventory[route]){bindStudio(el,route,previousShop);return}
 const back=el.querySelector('[data-parent]')?.dataset.parent;
 if(route==='order')bindCheckout(el);
 if(!back)return;
 el.addEventListener('pointerdown',e=>{
 if(e.button!==0||e.isPrimary===false||el.inert||!overlay.hidden||e.target.closest('iframe,input,.photo-viewer,[data-fine]'))return;
 const edge=e.clientX-el.getBoundingClientRect().left<Math.max(23,.09*el.clientWidth);
 const modal=route==='order'&&(!el.querySelector('.pointPicker').hidden||!el.querySelector('.confirmation').hidden);
 const type=modal?'dismiss':edge?'back':route==='order'&&e.target.closest('.methods,.choosePoint,.address')?'method':'back';
  down={id:e.pointerId,x:e.clientX,y:e.clientY,type};startTime=performance.now();drag='';dx=0;
 });
 el.addEventListener('pointermove',e=>{
 if(down?.id!==e.pointerId)return;
 dx=e.clientX-down.x;const dy=e.clientY-down.y;
 if(!drag){
 if(Math.hypot(dx,dy)<7)return;
 if(Math.abs(dy)>Math.abs(dx)){down=null;return}
 drag=down.type;
 if(dx<0&&drag==='back'){if(route==='music'&&!el.querySelector('.tray:not([hidden])'))drag='library';else{drag='';down=null;return}}
 try{el.setPointerCapture(e.pointerId)}catch{}
 }
 if(reduced.matches)return;
 if(drag==='back'&&route==='order')cash.drag(dx);if(drag==='back')el.style.transform=stretch(Math.max(0,dx),0,el);
 if(drag==='library')el.style.transform=stretch(Math.min(0,dx),0,el);
 });
 const end=e=>{
 if(!down||e.pointerId!==down.id)return;down=null;if(!drag)return;
 const ok=e.type==='pointerup'&&(Math.abs(dx)>el.clientWidth*.21||Math.abs(dx)>22&&Math.abs(dx)/(performance.now()-startTime)>.25);
 const last=drag;drag='';const node=el,from=node.style.transform;if(last==='back'&&route==='order')cash.finish(ok&&dx>0);
 if(last==='library'&&ok&&dx<0){transition('catalog','push');return}
 else if(last==='method'&&ok)el.querySelector(dx<0?'[data-method=door]':'[data-method=point]').click();
 else if(ok&&dx>0){if(el._dismiss?.()){node.style.transform='';return}goBack(back);return}
 node.style.transform='';if(from)animate(node,[{transform:from},{transform:'none'}],170)
 };
 for(const name of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(name,e=>{if(name!=='lostpointercapture'||e.target===el)end(e)});
}
function markup(route){if(extraViews[route])return extraViews[route]();if(route==='ig')return igMarkup();
 const r=D.releases[S.release];
 if(route==='lock')return status(true)+`<div class="lock-clock"><strong data-time>${time()}</strong><p data-date>${new Date().toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'})}</p></div><div class="lock-center"></div><div class="lock-bottom"><button class="shutter4" aria-label="Камера со вспышкой">${glyph("camera")}</button><button class="iosUnlock" data-action="unlock">Смахни вверх</button></div>`;
 if(route==='gold'||route==='tee'||route==='order')return shopUI(route);
 if(route==='home')return homeMarkup();
 if(route==='music')return albumScreen();
 if(route==='catalog')return libraryScreen();
 if(route==='shows')return status(true)+nav('Афиша')+`<div class="tabs" role="tablist" aria-label="События" style="--tab-x:${S.tab==='archive'?'100%':'0%'}"><button role="tab" id="upcoming-tab" data-tab="upcoming" tabindex="${S.tab==='upcoming'?0:-1}" aria-controls="show-list" aria-selected="${S.tab==='upcoming'}">Предстоящие</button><button role="tab" id="archive-tab" data-tab="archive" tabindex="${S.tab==='archive'?0:-1}" aria-controls="show-list" aria-selected="${S.tab==='archive'}">Архив</button></div><div class="body" id="show-list" role="tabpanel" aria-labelledby="${S.tab}-tab">${showList()}</div>`;
 if(route==='show-detail')return showScreen(D.shows[S.show]);
 if(route==='photos')return status()+nav('Фотоплёнка')+`<div class="body"><div class="photo-grid">${S.photos.map((p,i)=>`<button data-photo="${i}" aria-label="Открыть фото ${i+1}"><img src="${p.thumb||p.url}" alt="${E(p.name)}" loading="lazy" decoding="async"></button>`).join('')}</div><p class="album-note">${S.photos.length} фото · HighSwag</p></div>`;
 if(route==='photo'){const p=S.photos[S.photo];return status(true)+nav('Фото','photos')+`<div class="photo-viewer"><img class="photo-current" src="${p.url}" alt="${E(p.name)}" draggable="false">${S.photo===2?concert():atmosphere(S.photo)}</div><div class="photo-caption">${S.photo+1} из ${S.photos.length} · ${E(p.name)}</div>`;}
 if(route==='contact'){const booking=[D.artist.booking],social=D.artist.publicLinks.filter(l=>!['Spotify','Apple Music','Яндекс Музыка','VK'].includes(l.label)),music=D.artist.publicLinks.filter(l=>['Spotify','Apple Music','Яндекс Музыка'].includes(l.label));return status()+nav('Контакты')+`<div class="body lined"><div class="contact-card"><img src="${D.avatar}" alt="HighSwag"><span><h3>HighSwag</h3><p>ТЬОМНЫЕ ДЕНЬГИ</p></span></div>${[['Сотрудничество',booking],['Соцсети',social],['Музыка',music]].map(([title,links])=>`<h3 class="group-title">${title}</h3><div class="group">${links.map(l=>`<div class="contact-item"><a class="contact-row" href="${E(l.url)}" target="_blank" rel="noopener noreferrer"><small>${E(l.label)}</small><span>${E(l.handle||'Открыть')}<b aria-hidden="true">›</b></span></a>${l.handle?.startsWith('@')?`<button class="copy-handle" data-copy="${E(l.handle)}" aria-label="Скопировать ${E(l.handle)}">Копия</button>`:''}</div>`).join('')}</div>`).join('')}</div>`;}
 if(route==='settings')return prefsUI();

 return '';
}
/* ===== 0.22 — вставляется внутрь оболочки телефона (перед function isPast) =====
   1. Главный экран: две страницы по 16 ячеек, док, перестановка значков удержанием (без удаления); значок встаёт в ячейку, куда бросили.
   2. Двойной Home: приложения карточками, свайп вверх закрывает (вместо лотка значков снизу).
   Пользуется замыканием оболочки: S, T, D, names, app, icon, markup, status, transition, overlay, stage,
   hideOverlay, settleViews, animate, announce, feedback, reduced, musicView, playerTimer, appRoute. */
const HOME_KNOWN=['chatgpt','soundcloud','store','chats','pack','calls','ig','gold','tee','shows','photos','settings','music','telegram','contact'];
const HOME_COLS=4, HOME_ROWS=4, HOME_SLOTS=HOME_COLS*HOME_ROWS, HOME_DOCK_MAX=5, HOME_PAGES=2;
const homeGoods=k=>k==='gold'||k==='tee';
function homeDefault(){
 const pages=Array.from({length:HOME_PAGES},()=>Array(HOME_SLOTS).fill(null));
 pages[0][0]='gold';pages[0][2]='tee';
 ['ig','photos','shows','pack','chats','chatgpt','soundcloud','store'].forEach((k,i)=>pages[0][i+8]=k);
 return {pages,dock:['music','telegram','calls','contact','settings']}
}
const vacant=(page,number)=>page.findIndex((k,i)=>!k&&(number||i>=8));
function loadHome(){
 const h=homeDefault();
 try{
  const d=JSON.parse(localStorage.getItem('hs-home-ios9'));
  if(!d||!Array.isArray(d.pages)||!Array.isArray(d.dock))return h;
  const seen=new Set(['gold','tee']),ok=k=>HOME_KNOWN.includes(k)&&!seen.has(k)&&(seen.add(k),true);
  const dock=d.dock.slice(0,HOME_DOCK_MAX).filter(ok);
  const pages=h.pages.map((old,p)=>old.map((key,i)=>{
   if(!p&&i<8)return key;
   const k=d.pages[p]?.[i];return d.showcase===1&&ok(k)?k:null
  }));
  const items=d.pages.flat().concat(HOME_KNOWN).filter(ok);
  if(d.showcase!==1){
   if(dock.length===4&&items.includes('calls'))dock.splice(2,0,...items.splice(items.indexOf('calls'),1));
  }
  for(const key of items){
   const number=pages.findIndex((page,p)=>vacant(page,p)>=0);
   if(number<0)return h;
   pages[number][vacant(pages[number],number)]=key
  }
  return {pages,dock}
 }catch{return h}
}
let HL=loadHome(),homePage=0,homeEdit=false;
function saveHome(){try{localStorage.setItem('hs-home-ios9',JSON.stringify({...HL,showcase:1}));}catch{}}
const homeCell=i=>'grid-column:'+(i%HOME_COLS+1)+';grid-row:'+(Math.floor(i/HOME_COLS)+1);

function homeMarkup(){
 const n=HL.pages.length,cell=(k,i)=>k?app(k).replace('<button class="app"',`<button class="app" style="${homeCell(i)}"`):'';
 return status(true)+`<div class="body"><div class="home-content hs-home"><div class="home-pages"><div class="home-strip" style="width:${n*100}%;transform:translateX(${-homePage*100/n}%)">${HL.pages.map((list,i)=>`<div class="home-page apps" style="flex-basis:${100/n}%" data-home-list="p${i}">${list.map(cell).join('')}</div>`).join('')}</div></div><button class="pianoShortcut" data-no-clay aria-label="Бег по пианино. Смахни вправо или нажми">${sticker('19')}Бег по пианино →</button><div class="page-dots" aria-hidden="true">${HL.pages.map((_,i)=>`<i class="${i===homePage?'on':''}"></i>`).join('')}</div><div class="dock apps hs-dock" data-home-list="dock">${HL.dock.map(app).join('')}</div></div></div>`;
}
function bindHome(view){
 homeEdit=false;
 const home=view.querySelector('.hs-home');if(!home)return;
 home.querySelector('.pianoShortcut').addEventListener('click',e=>{e.stopPropagation();launchPiano()});const strip=home.querySelector('.home-strip'),dots=[...home.querySelectorAll('.page-dots i')],dockEl=home.querySelector('[data-home-list=dock]'),n=HL.pages.length;
 const listEl=id=>home.querySelector('[data-home-list="'+id+'"]'),pageOf=id=>HL.pages[+id.slice(1)];
 const elOf=k=>home.querySelector('.app[data-app="'+k+'"]');
 const placeAt=(el,slot)=>{el.style.gridColumn=String(slot%HOME_COLS+1);el.style.gridRow=String(Math.floor(slot/HOME_COLS)+1);};
 const clearPos=el=>{el.style.gridColumn='';el.style.gridRow='';};
 let g=null,suppress=0;
 const setPage=(p,anim=true)=>{if(!homeEdit&&!HL.pages[1].some(Boolean))p=0;homePage=Math.max(0,Math.min(n-1,p));strip.style.transition=anim&&!reduced.matches?'':'none';strip.style.transform=`translateX(${-homePage*100/n}%)`;dots.forEach((d,i)=>d.classList.toggle('on',i===homePage));};
 const setEdit=on=>{if(homeEdit===on)return;homeEdit=on;home.classList.toggle('is-editing',on);if(on){feedback.haptic('hardware');announce('Режим перестановки значков. Home — готово.');}else{if(homePage&&!HL.pages[1].some(Boolean))setPage(0);saveHome();announce('Значки на месте');}};
 const cap=id=>{try{home.setPointerCapture(id);}catch{}};
 const flip=fn=>{const items=[...home.querySelectorAll('.app:not(.home-float)')],before=new Map(items.map(el=>[el,el.getBoundingClientRect()]));fn();if(reduced.matches)return;
  for(const el of items){if(el.classList.contains('is-ghost')||!el.animate)continue;const a=before.get(el),b=el.getBoundingClientRect(),dx=a.left-b.left,dy=a.top-b.top;if(dx||dy)el.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:180,easing:'cubic-bezier(.2,.8,.2,1)'});}};
 const startDrag=e=>{const a=g.appEl,r=a.getBoundingClientRect(),hb=home.getBoundingClientRect();g.mode='drag';cap(g.id);clearTimeout(g.hold);
  g.key=a.dataset.app;g.ghost=a;g.list=a.closest('[data-home-list]').dataset.homeList;g.slot=g.list==='dock'?-1:pageOf(g.list).indexOf(g.key);g.ox=e.clientX-r.left;g.oy=e.clientY-r.top;
  const fl=a.cloneNode(true);fl.classList.add('home-float');fl.classList.remove('is-pressed');fl.removeAttribute('data-app');fl.style.gridColumn='';fl.style.gridRow='';fl.style.left=(r.left-hb.left)+'px';fl.style.top=(r.top-hb.top)+'px';fl.style.width=r.width+'px';home.append(fl);g.fl=fl;a.classList.add('is-ghost');g.edgeDir=0;};
 const leaveSource=()=>{if(g.list==='dock')HL.dock.splice(HL.dock.indexOf(g.key),1);else pageOf(g.list)[g.slot]=null;};
 const dragMove=e=>{const hb=home.getBoundingClientRect(),x=e.clientX,y=e.clientY;g.fl.style.left=(x-hb.left-g.ox)+'px';g.fl.style.top=(y-hb.top-g.oy)+'px';
  const dir=x<hb.left+18?-1:x>hb.right-18?1:0,can=dir&&homePage+dir>=0&&homePage+dir<n;
  if(!can){g.edgeDir=0;clearTimeout(g.edgeTimer);}
  else if(g.edgeDir!==dir){g.edgeDir=dir;clearTimeout(g.edgeTimer);g.edgeTimer=setTimeout(()=>{if(!g||g.mode!=='drag'||g.edgeDir!==dir)return;g.edgeDir=0;setPage(homePage+dir);setTimeout(()=>{if(g&&g.mode==='drag')dragMove(g.last);},330);},520);}
  const dr=dockEl.getBoundingClientRect();
  if(y>dr.top-6){ // док: упорядоченный ряд до четырёх значков
   const idx=[...dockEl.children].filter(el=>el!==g.ghost).filter(el=>{const r=el.getBoundingClientRect();return r.left+r.width/2<x;}).length;
   if(g.list==='dock'){if(HL.dock.indexOf(g.key)===idx)return;flip(()=>{HL.dock.splice(HL.dock.indexOf(g.key),1);HL.dock.splice(idx,0,g.key);dockEl.insertBefore(g.ghost,[...dockEl.children].filter(c=>c!==g.ghost)[idx]||null);});return;}
   if(HL.dock.length>=HOME_DOCK_MAX)return;
   flip(()=>{leaveSource();HL.dock.splice(idx,0,g.key);clearPos(g.ghost);dockEl.insertBefore(g.ghost,[...dockEl.children].filter(c=>c!==g.ghost)[idx]||null);g.list='dock';g.slot=-1;});return;}
  // страница: ячейка под пальцем
  const target='p'+homePage,el=listEl(target),lr=el.getBoundingClientRect(),cs=getComputedStyle(el),pl=parseFloat(cs.paddingLeft)||0,pt=parseFloat(cs.paddingTop)||0,gap=parseFloat(cs.columnGap)||0;
  const cw=parseFloat(cs.gridTemplateColumns)||(lr.width-pl*2)/HOME_COLS,rh=parseFloat(cs.gridTemplateRows)||lr.height/HOME_ROWS;
  const col=Math.max(0,Math.min(HOME_COLS-1,Math.floor((x-lr.left-pl+gap/2)/(cw+gap)))),row=Math.max(0,Math.min(HOME_ROWS-1,Math.floor((y-lr.top-pt)/rh))),slot=row*HOME_COLS+col;
  if(g.list===target&&g.slot===slot){g.dwellSlot=g.dwellOk=null;clearTimeout(g.dwellT);return;}
  if(!homePage&&slot<8){clearTimeout(g.dwellT);g.dwellSlot=g.dwellOk=null;return}const page=pageOf(target),occ=page[slot];
  if(occ&&occ!==g.key){ // ячейка занята: её значок уходит на место перетаскиваемого (из дока — в первую свободную ячейку)
   // обмен только после короткой задержки над ячейкой или при броске — иначе значок, который проносят через экран, расталкивал бы соседей по пути
   if(g.dwellOk!==slot){if(g.dwellSlot!==slot){g.dwellSlot=slot;clearTimeout(g.dwellT);g.dwellT=setTimeout(()=>{if(g&&g.mode==='drag'&&g.dwellSlot===slot){g.dwellOk=slot;dragMove(g.last);}},260);}return;}
   const oe=elOf(occ);
   if(g.list==='dock'){const free=vacant(page,homePage);if(free<0)return;flip(()=>{page[free]=occ;placeAt(oe,free);leaveSource();page[slot]=g.key;el.append(g.ghost);placeAt(g.ghost,slot);});}
   else{const from=pageOf(g.list),src=g.list,ss=g.slot;flip(()=>{from[ss]=occ;if(src!==target)listEl(src).append(oe);placeAt(oe,ss);page[slot]=g.key;if(src!==target)el.append(g.ghost);placeAt(g.ghost,slot);});}
  }else flip(()=>{leaveSource();page[slot]=g.key;if(g.list!==target)el.append(g.ghost);placeAt(g.ghost,slot);});
  g.list=target;g.slot=slot;g.dwellSlot=g.dwellOk=null;clearTimeout(g.dwellT);
 };
 const endGesture=cancel=>{if(!g)return;
  if(!cancel&&g.mode==='drag'&&g.dwellSlot!=null&&g.dwellOk!==g.dwellSlot){g.dwellOk=g.dwellSlot;dragMove(g.last);} // бросили на чужой значок раньше задержки — меняем местами сразу
  const q=g;g=null;clearTimeout(q.hold);clearTimeout(q.edgeTimer);clearTimeout(q.dwellT);try{home.releasePointerCapture(q.id);}catch{}
  if(q.mode==='drag'){suppress=performance.now()+450;const fl=q.fl,gr=q.ghost.getBoundingClientRect(),hb=home.getBoundingClientRect(),done=()=>{fl.remove();q.ghost.classList.remove('is-ghost');};
   if(reduced.matches||!fl.animate)done();else fl.animate([{left:fl.style.left,top:fl.style.top,transform:'scale(1.12)'},{left:(gr.left-hb.left)+'px',top:(gr.top-hb.top)+'px',transform:'scale(1)'}],{duration:150,easing:'cubic-bezier(.2,.8,.2,1)'}).finished.then(done,done);
   saveHome();}
  else if(q.mode==='swipe'){suppress=performance.now()+450;const dx=q.dx||q.last.clientX-q.x;if(!cancel&&!homePage&&!homeEdit&&dx>Math.max(33,home.clientWidth*.14)&&dx>Math.abs(q.last.clientY-q.y)*1.12){setPage(0,false);launchPiano();return}setPage(homePage+(cancel||Math.abs(dx)<40?0:dx<0?1:-1));}
 };
 view._homeDone=()=>{if(g)endGesture(true);if(homeEdit){setEdit(false);return true;}if(homePage!==0){setPage(0);return true;}return false;};
 view._abortGesture=()=>endGesture(true);
 home.addEventListener('pointerdown',e=>{if(e.button!==0||g||!overlay.hidden)return;const tileBtn=e.target.closest('.app'),appEl=homeGoods(tileBtn?.dataset.app)?null:tileBtn;if(!appEl&&!e.target.closest('.home-pages,.pianoShortcut'))return;
  g={id:e.pointerId,x:e.clientX,y:e.clientY,appEl,mode:'',moved:false,last:e};
  if(appEl&&!homeEdit)g.hold=setTimeout(()=>{if(!g||g.moved||g.mode)return;setEdit(true);suppress=performance.now()+700;startDrag(g.last);},480);});
 home.addEventListener('pointermove',e=>{if(!g||e.pointerId!==g.id)return;g.last=e;const dx=e.clientX-g.x,dy=e.clientY-g.y;
  if(g.mode==='drag'){dragMove(e);return;}
  if(g.mode==='swipe'){g.dx=dx;if(!homeEdit&&!homePage&&!HL.pages[1].some(Boolean))return;const edge=(homePage===0&&dx>0)||(homePage===n-1&&dx<0);strip.style.transform=`translateX(calc(${-homePage*100/n}% + ${dx*(edge?.25:1)}px))`;return;}
  if(g.mode||Math.hypot(dx,dy)<=8)return;
  g.moved=true;clearTimeout(g.hold);
  if(homeEdit&&g.appEl){startDrag(e);dragMove(e);}
  else if(Math.abs(dx)>Math.abs(dy)&&!(g.appEl&&g.appEl.closest('.hs-dock'))){g.mode='swipe';g.dx=dx;cap(g.id);strip.style.transition='none';}
  else g.mode='none';});
 const up=e=>{if(g&&e.pointerId===g.id)endGesture(e.type==='pointercancel');};
 home.addEventListener('pointerup',up);home.addEventListener('pointercancel',up);
 // Теряет захват сам главный экран — жест оборван. Событие от значка (неявный захват касания уходит при нашем setPointerCapture) не считается.
 home.addEventListener('lostpointercapture',e=>{if(e.target===home&&g&&e.pointerId===g.id&&g.mode)endGesture(true);});
 view.addEventListener('click',e=>{if(!e.target.closest('.hs-home'))return;if(homeEdit||performance.now()<suppress){e.preventDefault();e.stopPropagation();}},true);
}

/* ---- переключатель приложений: карточки, свайп вверх закрывает ---- */
let sw=null,swSuppress=0;
function closeApp(key){
 if(!S.recent.includes(key))return;
 S.recent=S.recent.filter(k=>k!==key);
 if(appRoute(S.route)===key){transition('home','instant');stage.inert=true;if(currentView)currentView.inert=true;}
 if(key==='music'){haltAudio();clearTimeout(playerTimer);if(currentView===musicView)currentView=null;musicView?.remove();musicView=null;}
 
 
 announce(names[key]+' закрыто. Сохранения оставлены.');
}
function openFromSwitcher(key){
 if(overlayClosing)return;
 if(key==='home'){hideOverlay();if(S.route!=='home')transition('home','home');}
 else if(appRoute(S.route)===key)hideOverlay(true);
 else{hideOverlay();transition(key,'open');}
}
function switcher(){
 if(S.asleep||S.off||S.route==='lock')return;
 if(!overlay.hidden){hideOverlay(true);return;}
 
 if(S.route!=='ig'&&S.route!=='piano'&&S.route!=='chatgpt')currentView?._stopFX?.();currentView?._homeDone&&homeEdit&&currentView._homeDone();
 settleViews();modalReturn=document.activeElement;gestureAbort();stage.inert=true;overlayClosing=false;++overlayVersion;sw=null;
 const keys=['home',...S.recent.filter(k=>HOME_KNOWN.includes(k)&&k!=='telegram')];
 const bw=stage.clientWidth,bh=stage.clientHeight,cw=Math.round(bw*.5),s=cw/bw,ch=Math.round(bh*s);
 const shot=k=>`<div data-view="${k}" class="sw-mini view${k==='home'?' wall':''}" style="width:${bw}px;height:${bh}px;transform:scale(${s})" inert>${markup(k)}</div>`;
 overlay.hidden=false;overlay.dataset.kind='switcher';
 overlay.innerHTML=`<div class="switcher wall" role="dialog" aria-modal="true" aria-label="Открытые приложения"><div class="sw-row">${keys.map(k=>`<div class="sw-item" data-sw="${k}"><div class="sw-card" role="button" tabindex="0" data-sw-open="${k}" aria-label="${k==='home'?'Главный экран':names[k]+'. Свайп вверх закрывает'}" style="width:${cw}px;height:${ch}px">${shot(k)}</div><div class="sw-meta">${k==='home'?'<span class="sw-home-label">Домой</span>':app(k)}</div></div>`).join('')}</div><p class="sw-hint">${keys.length>1?'Смахни карточку вверх, чтобы закрыть':'Открытых приложений нет'}</p></div>`;
 const row=overlay.querySelector('.sw-row'),items=[...row.querySelectorAll('.sw-item')],first=items[S.route==='home'||items.length<2?0:1];
 row.scrollLeft=first.offsetLeft-(row.clientWidth-first.offsetWidth)/2;
 animate(overlay.firstElementChild,[{opacity:0,transform:'scale(1.08)'},{opacity:1,transform:'none'}],T.recentTray||200);
 first.querySelector('.sw-card').focus({preventScroll:true});
}
overlay.addEventListener('pointerdown',e=>{
 if(overlay.dataset.kind!=='switcher'||overlayClosing||e.button!==0||sw)return;
 const card=e.target.closest('.sw-card');
 if(!card){if(!e.target.closest('.sw-item'))sw={id:e.pointerId,bg:true,x:e.clientX,y:e.clientY,t:performance.now(),mode:''};return;}
 sw={id:e.pointerId,card,item:card.closest('.sw-item'),key:card.dataset.swOpen,x:e.clientX,y:e.clientY,t:performance.now(),mode:'',dy:0,mouse:e.pointerType==='mouse'};
});
overlay.addEventListener('pointermove',e=>{
 if(!sw||e.pointerId!==sw.id)return;const dx=e.clientX-sw.x,dy=e.clientY-sw.y,row=overlay.querySelector('.sw-row');
 if(sw.bg){if(Math.hypot(dx,dy)>=8)sw.mode='native';return;}
 if(!sw.mode){if(Math.hypot(dx,dy)<8)return;
  if(Math.abs(dy)>Math.abs(dx)&&dy<0){sw.mode='lift';try{overlay.setPointerCapture(sw.id);}catch{}}
  else if(sw.mouse&&row){sw.mode='pan';sw.sx=row.scrollLeft;row.style.scrollSnapType='none';try{overlay.setPointerCapture(sw.id);}catch{}}
  else sw.mode='native';}
 if(sw.mode==='lift'){sw.dy=Math.min(0,dy);sw.item.style.transform=`translateY(${sw.dy*(sw.key==='home'?.18:1)}px)`;sw.item.style.opacity=sw.key==='home'?'1':String(Math.max(.25,1+sw.dy/260));}
 else if(sw.mode==='pan'&&row)row.scrollLeft=sw.sx-dx;
});
function swEnd(e,cancel){
 if(!sw||e.pointerId!==sw.id)return;const q=sw;sw=null;try{overlay.releasePointerCapture(q.id);}catch{}
 // Касание без движения: открыть карточку или закрыть переключатель. Через click нельзя — оболочка глушит клики не по кнопкам.
 if(!q.mode){if(!cancel&&performance.now()-q.t<600){if(q.bg)hideOverlay(true);else openFromSwitcher(q.key);}return;}
 swSuppress=performance.now()+400;
 if(q.mode==='pan'){const row=overlay.querySelector('.sw-row');if(row)row.style.scrollSnapType='';return;}
 if(q.mode!=='lift')return;
 const fast=performance.now()-q.t<280&&q.dy<-36;
 if(!cancel&&q.key!=='home'&&(q.dy<-70||fast)){
  const fin=()=>{const row=q.item.parentNode;q.item.remove();closeApp(q.key);if(row&&row.querySelectorAll('.sw-item').length<2){const hint=overlay.querySelector('.sw-hint');if(hint)hint.textContent='Открытых приложений нет';}overlay.querySelector('.sw-card')?.focus({preventScroll:true});};
  if(reduced.matches||!q.item.animate)fin();else q.item.animate([{transform:q.item.style.transform||'none',opacity:q.item.style.opacity||1},{transform:`translateY(${-q.item.offsetHeight*1.3}px)`,opacity:0}],{duration:190,easing:'cubic-bezier(.3,0,.8,.4)',fill:'forwards'}).finished.then(fin,fin);
 }else{const from=q.item.style.transform;q.item.style.transform='';q.item.style.opacity='';animate(q.item,[{transform:from||'none'},{transform:'none'}],160);}
}
overlay.addEventListener('pointerup',e=>swEnd(e,false));
overlay.addEventListener('pointercancel',e=>swEnd(e,true));
overlay.addEventListener('keydown',e=>{
 if(overlay.dataset.kind!=='switcher')return;const card=e.target.closest?.('.sw-card');if(!card)return;
 if(e.key==='Enter'||e.key===' '){e.preventDefault();openFromSwitcher(card.dataset.swOpen);}
 else if(['Delete','Backspace','ArrowUp'].includes(e.key)&&card.dataset.swOpen!=='home'){e.preventDefault();card.closest('.sw-item').remove();closeApp(card.dataset.swOpen);overlay.querySelector('.sw-card')?.focus({preventScroll:true});}
});

function isPast(a){if(a.end)return Date.now()>=Date.parse(a.end);return Date.now()>Date.parse(a.date+'T23:59:59'+(a.offset||'+03:00'));}
const lucio={
 art:'assets/0b183732d2cc.jpg', poster:'assets/7a46faee306b.jpg', stickers:["assets/cd7551a392e3.webp", "assets/d6a3a41aab59.webp", "assets/6fbe76bf72f3.webp", "assets/60bf11b86e10.webp", "assets/efa74c8d5947.webp", "assets/6f4a6a3baf1e.webp", "assets/8a820727ac9c.webp", "assets/2e2f79ab7bb0.webp", "assets/17d191f0e367.webp", "assets/31626536d382.webp", "assets/988cca58a199.webp", "assets/c015cc67586c.webp"],
 yandex:'https://music.yandex.ru/album/45298537', apple:'https://music.apple.com/us/album/tranjirio-lucio/6842873334',
 hub:'https://link.rpluslb.ru/tranjirio_lucio', vk:'https://music.vk.com/link/nJzGX', spotify:'https://open.spotify.com/album/2GTRTGJvlGMfUGWTEMD3HC',
 tracks:[
 ['TRANJIRIO LUCIO','','1:26',6842873335],['BOISYA NOCHI','oracle','2:19',6842873336],
 ['TAINAYA KOMNATA','DJ ASHANTI','2:34',6842873337],['VO SNE','DJ ASHANTI','2:15',6842873338],
 ['ALOALOALO!!','Baby Cute','2:06',6842873339],['SPOOKY MANIPULATOR','','2:00',6842873641],
 ['PROSTO ETO PROSTO','','1:48',6842873642],['TRUSY','Kinderlil, The Narcissus','1:54',6842873643],
 ['70 STAKANS','','1:12',6842873644],['BRATAN','SLOHKU','1:44',6842873645],
 ['RAP','','2:42',6842873646],['PEREDUMAL','wysa, скэрл','2:42',6842873647]
 ]};
D.shows.unshift({title:'HighSwag × XTRACE × AUGUST',date:'2027-01-09',displayDate:'9 января 2027',city:'Москва',venue:'Castle Hall',sourceDetails:'Презентация TRANJIRIO LUCIO и старые хиты. Москва, ул. Вишнёвая, 13.',poster:lucio.poster,url:'https://t.me/highswag/4567',linkLabel:'Анонс HighSwag',tickets:'https://moscow.qtickets.events/281457-novogodnie-kanikuly-kh-highswag',time:'17:00',end:'2027-01-09T22:00:00+03:00'});
const away=(url,html,cl='')=>`<a class="${cl}" href="${E(url)}" target="_blank" rel="noopener noreferrer">${html}</a>`;
// An album link never impersonates an audio stream. File handles live in this tab.
const recordTracks=lucio.tracks.map(([name,ft,len,id],i)=>{
 const conf=window.HS_AUDIO?.[i+1],f=typeof conf==='string'?conf:conf?.file;
 const src=typeof f==='string'&&/^[^<>\\/:?#]+\.(mp3|wav|m4a|ogg|flac|aac)$/i.test(f)?'music/'+encodeURIComponent(f):'';
 return {name,artist:'HighSwag'+(ft?' · '+ft:''),len,id,i,src,preview:!!src&&!conf?.full}
});
const onboard=[{name:'4S RADIO',artist:'Инструментал сайта',len:'1:04',i:0,id:'radio',src:'assets/71a4c51ef8d3.mp3'}];
const first=recordTracks.find(t=>t.src);
const saved=recordTracks[+pref.get('songNo',0)];
const deckState={source:first?'album':'radio',custom:[],pos:saved?.src?saved.i:first?.i||0,customPos:0,hearts:new Set(pref.get('starred','').split(',').filter(Boolean)),onlyStars:false};
const speaker=new Audio();speaker.preload='none';
function tracks(){return deckState.source==='files'?deckState.custom:deckState.source==='radio'?onboard:recordTracks}
function playing(){return tracks()[deckState.source==='files'?deckState.customPos:deckState.source==='album'?deckState.pos:0]||tracks()[0]}
function enabledTracks(){
 const a=tracks().filter(t=>t.src);
 if(deckState.onlyStars&&deckState.source==='album'){
  const liked=a.filter(t=>deckState.hearts.has(String(t.id)));if(liked.length)return liked
 }
 return a
}
function haltAudio(){speaker.pause();speaker.removeAttribute('src');speaker.load();if('mediaSession' in navigator){navigator.mediaSession.metadata=null;navigator.mediaSession.playbackState='none'}updateDock()}
function toggleSong(){if(speaker.paused)chooseTrack(playing().i,true);else speaker.pause()}
function chooseTrack(n,autoplay=false){
 const song=tracks()[n];if(!song?.src)return;
 if(deckState.source==='album'){deckState.pos=n;pref.set('songNo',n)}
 if(deckState.source==='files')deckState.customPos=n;
 if(speaker.getAttribute('src')!==song.src||speaker.error){
  speaker.src=song.src;speaker.volume=S.volume/16;
  if('mediaSession'in navigator&&window.MediaMetadata){
   try{navigator.mediaSession.metadata=new MediaMetadata({title:song.name,artist:song.artist,album:deckState.source==='album'?'TRANJIRIO LUCIO':'4S',artwork:[{src:new URL(lucio.art,location.href).href}]})}catch{}
  }
 }
 speaker.loop=enabledTracks().length===1;
 if(autoplay)speaker.play().catch(e=>{if(e.name!=='AbortError')notify(e.name==='NotAllowedError'?'Нажми Play для запуска':'Файл не открылся')});
 musicView?._music?.();refreshPad()
}
function stepTrack(dir,play=false){
 const a=enabledTracks(),from=a.indexOf(playing());if(!a.length)return;
 if(a.length===1&&from===0&&speaker.readyState){speaker.currentTime=0}
 chooseTrack(a[from<0?0:(from+dir+a.length)%a.length].i,play)
}
speaker.addEventListener('ended',()=>stepTrack(1,true));
for(const event of ['timeupdate','durationchange','play','pause','error','loadedmetadata'])speaker.addEventListener(event,()=>{
 if(currentView===musicView)musicView?._meter?.();
 if(event==='play'||event==='pause'){
  if('mediaSession'in navigator)navigator.mediaSession.playbackState=!speaker.hasAttribute('src')?'none':speaker.paused?'paused':'playing';
  updateDock()
 }
});
if('mediaSession'in navigator){
 const handlers={play:()=>chooseTrack(playing().i,true),pause:()=>speaker.pause(),previoustrack:()=>stepTrack(-1,true),nexttrack:()=>stepTrack(1,true),seekto:e=>{if(Number.isFinite(speaker.duration))speaker.currentTime=Math.max(0,Math.min(e.seekTime,speaker.duration))}};
 for(const [key,fn]of Object.entries(handlers))try{navigator.mediaSession.setActionHandler(key,fn)}catch{}
}
function updateDock(el=currentView){
 const btn=el?.querySelector('[data-echo]'),on=!speaker.paused,loaded=speaker.hasAttribute('src');
 if(btn){
  btn.hidden=!loaded;btn.parentNode.classList.toggle('hasSong',loaded);
  if(loaded){btn.dataset.hot=String(on);btn.querySelector('span').innerHTML=moldIcon(on?'pause':'play',true);btn.setAttribute('aria-label',(on?'Пауза. ':'Продолжить. ')+playing().name);btn.title=playing().name}
 }
 const tile=el?.querySelector('[data-app=music] .tile');
 if(tile){
  let eq=tile.querySelector('.tinyEQ');
  if(on&&!eq){eq=document.createElement('i');eq.className='tinyEQ';eq.setAttribute('aria-hidden','true');eq.innerHTML='<u></u><u></u><u></u><u></u>';tile.append(eq)}
  if(!on)eq?.remove()
 }
}
window.addEventListener('pagehide',e=>{if(!e.persisted){haltAudio();for(let t of deckState.custom)URL.revokeObjectURL(t.src)}});

function albumScreen(){
 return status(true)+`<section class="musicShell">
 <header class="nav" data-parent="home"><button data-songs aria-label="Список треков">${moldIcon('grid')}</button><h2 tabindex="-1">Музыка</h2><button data-source aria-label="Источники музыки">${moldIcon('dots')}</button></header>
 <div class="turntable" role="button" tabindex="0" data-fine><div class="lp"><i></i><img alt=""></div><div class="sleeve"><img alt="TRANJIRIO LUCIO" src="${lucio.art}"></div></div>
 <div class="nowSong"><div aria-live="polite"><b></b><small></small></div><button data-heart aria-label="Добавить в любимые">${moldIcon('heart')}</button></div>
 <div class="timeline"><input data-no-clay type="range" min="0" max="1000" value="0" aria-label="Позиция в треке"><div><small></small><small></small></div></div>
 <div class="transport"><div class="playLabel">4S Radio<small>Инструментал сайта</small></div><button aria-label="Предыдущий трек"  data-step-song="-1">${moldIcon('skip',true)}</button><button class="listenNow" data-play aria-label="Играть">${moldIcon('play',true)}</button>
<button aria-label="Следующий трек" data-step-song="1">${moldIcon('skip',true)}</button></div>
 <div class="platforms4" aria-label="Слушать альбом на площадках">${[[lucio.apple,'Apple Music'],[lucio.vk,'VK Музыка'],[lucio.yandex,'Яндекс'],[lucio.spotify,'Spotify']].map(([url,n],i)=>away(url,`<i class="plat-${i}"></i><span>${n}</span>`)).join('')}</div>
 </section><div class="tray" role="dialog" aria-modal="true" hidden></div><input hidden type="file" accept="audio/*,.mp3,.m4a,.flac,.wav,.ogg" multiple data-audio-files>`
}
function bindAlbum(v){
 const q=x=>v.querySelector(x),panel=q('.tray'),main=q('.musicShell'),picker=q('[data-audio-files]'),seek=q('.timeline input'),lp=q('.lp'),play=q('[data-play]'),heart=q('[data-heart]');
 let last='',start=null,modal='';
 const queueHeader=title=>`<header><h3>${title}</h3><button data-fold aria-label="Закрыть">${moldIcon('close')}</button></header>`;
 function close(){if(panel.hidden)return false;panel.hidden=true;panel.replaceChildren();main.inert=false;modal='';return true}
 const open=(name,html)=>{
  modal=name;panel.hidden=false;main.inert=true;panel.innerHTML=html;
  panel.querySelector('[data-fold]').focus({preventScroll:true})
 };
 function queue(mode=deckState.source==='files'?'files':'album'){
  const local=mode==='files',current=playing(),items=local?deckState.custom:recordTracks;
  open('queue',queueHeader(local?'Мои файлы':'TRANJIRIO LUCIO')+
   (local?'':`<div class="setTabs"><button data-stars="0" aria-pressed="${!deckState.onlyStars}">Все · 12</button><button data-stars="1" aria-pressed="${deckState.onlyStars}">Любимые · ${deckState.hearts.size}</button></div>`)+
   `<div class="body queueList">${items.filter(t=>local||!deckState.onlyStars||deckState.hearts.has(String(t.id))).map(t=>`<button data-index="${t.i}" data-scope="${mode}" aria-pressed="${t===current}"><img alt="" src="${lucio.stickers[t.i%12]}"><span><b>${E(t.name)}</b><small>${E(t.artist)}</small></span><small>${t.src?(t.preview?'Превью':t.len):t.len+' ›'}</small></button>`).join('')||'<p>Нажми на сердце рядом с треком, чтобы добавить его сюда.</p>'}</div><button class="cream" data-action="catalog">Другие релизы</button>`);
  const a=panel.querySelector('[data-index][aria-pressed=true]');if(a)q('.queueList').scrollTop=Math.max(0,a.offsetTop-a.offsetHeight-2)
 }
 function detailTrack(t){
  const yes=deckState.hearts.has(String(t.id));
  open('info',queueHeader('О треке')+`<div class="body services"><img class="trackGem" alt="" src="${lucio.stickers[t.i]}"><p>${E(t.name)}</p><small>${E(t.artist)} · ${t.len}</small>
  <button class="cream" data-fav="${t.id}" aria-pressed="${yes}">${yes?'Убрать из любимых':'В любимые'}</button>
  <small>Превью пока нет. Открыть трек отдельно</small><div class="links">${away(lucio.apple+'?i='+t.id,'Apple Music ↗')}${away(lucio.yandex+'/track/'+(159172708+t.i),'Яндекс ↗')}</div></div><button class="cream" data-queue="album">К треклисту</button>`)
 }
 function sources(){
  open('source',queueHeader('Медиатека')+`<div class="body services"><button class="honey" data-queue="album">TRANJIRIO LUCIO</button>
  <button class="cream" data-radio>4S Radio · включить</button>
  ${deckState.custom.length?'<button class="cream" data-mine>Моя очередь</button>':''}<button class="cream" data-pick>Выбрать аудиофайлы</button>
  <small>Файлы остаются на устройстве до перезагрузки страницы.</small>
  <div class="links">${away(lucio.hub,'Все площадки ↗')}</div>
  <button class="cream" data-action="catalog">Другие релизы</button></div>`)
 }
 function update(){
  const t=playing(),album=deckState.source==='album',files=deckState.source==='files',single=enabledTracks().length===1;
  q('.nowSong b').textContent=t.name;q('.nowSong small').textContent=t.artist+(t.preview?' · превью':'');
  if(deckState.source==='radio'){q('.nowSong b').textContent='TRANJIRIO LUCIO';q('.nowSong small').textContent='HighSwag · 12 треков';}
  q('.playLabel').hidden=deckState.source!=='radio';
  q('.nowSong b').classList.toggle('long',t.name.length>17);
  q('.nowSong').title=t.name;lp.querySelector('img').src=lucio.stickers[t.i%12];
  heart.hidden=!album;heart.setAttribute('aria-pressed',String(deckState.hearts.has(String(t.id))));
  heart.setAttribute('aria-label',deckState.hearts.has(String(t.id))?'Убрать из любимых':'Добавить в любимые');
  main.classList.toggle('radioMode',deckState.source==='radio');main.classList.toggle('oneCut',single);q('.nav h2').textContent=files?'Мои треки':'Музыка';
  q('.turntable').setAttribute('aria-label','TRANJIRIO LUCIO. Открыть треклист');
  const skip=q('[data-step-song="1"]');skip.innerHTML=moldIcon(single?'grid':'skip',!single);skip.setAttribute('aria-label',single?'Открыть треклист':'Следующий трек');
  q('[data-step-song="-1"]').setAttribute('aria-label',single?'В начало':'Предыдущий трек');
  if(last!==t.name&&!reduced.matches){lp.animate([{transform:'translateX(-22%) rotate(-90deg)'},{transform:'none'}],{duration:420,easing:'cubic-bezier(.15,.83,.31,1.08)'})}
  last=t.name;meter()
 }

 function meter(){
  const t=playing(),dur=speaker.duration,ready=!!t.src&&Number.isFinite(dur)&&dur>0,isOn=!!t.src&&!speaker.paused;
  lp.classList.toggle('spinning',isOn);seek.disabled=!ready;seek.value=ready?speaker.currentTime*1000/dur:0;
  seek.style.setProperty('--pos',(Number(seek.value)/10)+'%');
  q('.timeline small:first-child').textContent=t.src?fmt(speaker.currentTime||0):'Трек '+(t.i+1)+' из 12';
  q('.timeline small:last-child').textContent=ready?fmt(dur):t.preview?'Превью':t.len;
  if(play.dataset.on!==String(isOn)){play.dataset.on=String(isOn);play.innerHTML=moldIcon(isOn?'pause':'play',true);play.setAttribute('aria-label',isOn?'Пауза':'Играть '+t.name)}
 }
 seek.oninput=()=>{if(!seek.disabled)speaker.currentTime=+seek.value*speaker.duration/1000};
 picker.onchange=()=>{
  const files=Array.from(picker.files||[]).filter(f=>f.type.startsWith('audio/')||/\.(wav|mp3|m4a|flac|ogg)$/i.test(f.name));
  if(!files.length)return;
  haltAudio();for(const t of deckState.custom)URL.revokeObjectURL(t.src);
  deckState.custom=files.map((f,i)=>({name:f.name.replace(/\.[^.]+$/,''),artist:'На устройстве',i,len:'—',src:URL.createObjectURL(f)}));
  picker.value='';deckState.source='files';close();chooseTrack(0,true)
 };
 v.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if('songs'in d)queue();else if('source'in d)sources();else if('fold'in d||d.action==='catalog')close();
  else if('heart'in d){const id=String(playing().id);if(!deckState.hearts.delete(id))deckState.hearts.add(id);pref.set('starred',[...deckState.hearts].join(','));if(!deckState.hearts.size)deckState.onlyStars=false;update()}
  else if('stepSong'in d){if(enabledTracks().length===1&&d.stepSong==='1')queue();else stepTrack(+d.stepSong,!speaker.paused)}
  else if(d.index!=null){const t=d.scope==='files'?deckState.custom[+d.index]:recordTracks[+d.index];if(!t.src){detailTrack(t);return}close();deckState.source=d.scope;chooseTrack(t.i,true)}
  else if('radio'in d){close();deckState.source='radio';chooseTrack(0,true)}
  else if('queue'in d)queue(d.queue)
  else if('fav'in d){const id=d.fav;if(!deckState.hearts.delete(id))deckState.hearts.add(id);pref.set('starred',[...deckState.hearts].join(','));if(!deckState.hearts.size)deckState.onlyStars=false;detailTrack(recordTracks.find(t=>String(t.id)===id))}
  else if('stars'in d){deckState.onlyStars=d.stars==='1';queue('album')}
  else if('pick'in d)picker.click();
  else if('mine'in d)queue('files');
  else if('play'in d)toggleSong()
 });
 const art=q('.turntable');
 art.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();queue()}};
 art.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;start=e.clientX;art.setPointerCapture(e.pointerId)};
 art.onpointerup=e=>{if(start===null)return;const dx=e.clientX-start;start=null;if(Math.abs(dx)>24)stepTrack(dx<0?1:-1,!speaker.paused);else queue()};art.onpointercancel=()=>start=null;
 v.addEventListener('keydown',e=>{if(modal||e.target===seek)return;if(['ArrowLeft','ArrowRight'].includes(e.key))stepTrack(e.key==='ArrowRight'?1:-1,!speaker.paused)});
 v._dismiss=close;v._stopFX=close;v._music=update;v._meter=meter
}

function libraryScreen(){
 return status(true)+nav('Релизы','music')+`<div class="body releases"><button data-back="music"><img alt="" src="${lucio.art}"><b>TRANJIRIO LUCIO</b><small>Альбом · 2026</small></button>${D.releases.map(r=>away(r.yandexAlbum?'https://music.yandex.ru/album/'+r.yandexAlbum:r.links[0].url,`<img loading="lazy" src="${D.covers[r.id]}" alt=""><b>${E(r.title)}</b><small>${E(r.subtitle)} ↗</small>`)).join('')}</div>`
}
function upcoming(a,i){
 return `<article class="concert"><button data-show="${i}" aria-label="Открыть афишу"><img src="${a.poster}" alt="${E(a.title)}"></button><div><h3>${E(a.city)} · ${a.time}</h3>${a.displayDate} · ${a.venue}</div>${away(a.tickets,'Купить билет ↗','ticket')}</article>`
}
function showList(){
 const list=D.shows.map((a,i)=>({a,i})).filter(({a})=>S.tab==='archive'?isPast(a):!isPast(a)).sort((x,y)=>S.tab==='archive'?y.a.date.localeCompare(x.a.date):x.a.date.localeCompare(y.a.date));
 return list.length?list.map(({a,i})=>a.tickets&&!isPast(a)?upcoming(a,i):`<button class="row archiveRow" data-show="${i}">${a.poster?`<img src="${a.poster}" alt="">`:''}<span><small>${E(a.displayDate)}</small><b>${E(a.title)}</b>${E([a.city,a.venue].filter(Boolean).join(' · '))}</span>›</button>`).join(''):`<div class="emptyStage">Новые даты появятся здесь.${away('https://t.me/highswag','Анонсы HighSwag ↗','ticket')}</div>`
}
function showScreen(a){
 return status(true)+nav(a.city,'shows')+`<div class="body posterView">${a.poster?`<img src="${a.poster}" alt="${E(a.title)}">`:''}<h3>${E(a.title)}</h3><div>${E(a.displayDate)} ${a.time?'· '+a.time:''}</div><p>${E(a.sourceDetails||a.venue)}</p>${away(a.url,E(a.linkLabel||'Анонс')+' ↗')}</div>${a.tickets&&!isPast(a)?away(a.tickets,'Купить билет ↗','ticket'):''}`
}

function settleViews(){stopAnimations();stage.querySelectorAll('.view').forEach(v=>{if(v!==currentView)clearView(v);});if(currentView){currentView.style.transform='';currentView.style.opacity='';currentView.style.zIndex='2';}}
function clearView(v){if(v===musicView){v.style.display='none';v.style.visibility='hidden';v.style.zIndex='0';v.inert=true;}else v.remove();}
function transition(route,kind='open',origin){
 if(S.off||S.asleep||S.booting)return;
 if((route==='music')&&route===S.route&&currentView)return;
 if(toast.textContent.includes('Home')||toast.textContent==='Зажми рамку, чтобы сломать'){clearTimeout(toastTimer);toast.classList.remove('visible')}
 cash.finish(false);const heldPose=currentView?.style.transform;gestureAbort();gestureAbort=()=>{};const serial=++navVersion,carry=heldPose;settleViews();const old=currentView,previousRoute=S.route;
 stage.querySelectorAll('.view').forEach(v=>{if(v!==old)clearView(v);});
 if(old){old._stopFX?.();const body=old.querySelector('.body');if(body)scrolls.set(S.route,body.scrollTop);old.inert=true;}
 S.route=route;root.dataset.route=route;if(route==='gold'||route==='tee'||route==='order')scrolls.delete(route);
 const el=route==='music'&&musicView?musicView:document.createElement('section');if(!el.isConnected){el.className='view'+(['home','lock'].includes(route)?' wall':'');el.dataset.view=route;el.setAttribute('aria-label',route==='piano'?'Бег по пианино':route==='lock'?'Экран блокировки':names[route]||route);el.innerHTML=markup(route);stage.append(el);}if(route==='music')musicView=el;currentView=el;el.style.display='';el.style.visibility='visible';el.style.zIndex='2';el.inert=false;if(old&&old!==el)old.style.zIndex='1';
 const body=el.querySelector('.body');if(body)body.scrollTop=scrolls.get(route)||0;
 bindSlider(el.querySelector('[data-slider]'));if(route==='photo')bindPhoto(el);if(route==='home'){bindHome(el);tip(el);updateDock(el)} liveWall(el);if(route==='music'){if(!el._music)bindAlbum(el);el._music()}bindIOS(el,route,previousRoute);if(names[route]){S.recent=[route,...S.recent.filter(k=>k!==route)].slice(0,8);}
 if(kind==='home'){const target=el.querySelector(`.apps [data-app=${appRoute(previousRoute)}] .tile`);if(target){const r=target.getBoundingClientRect();origin={x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height};}}
 const bounds=stage.getBoundingClientRect();let p=[];
 const source=origin||{x:bounds.x+bounds.width/2,y:bounds.y+bounds.height*.45,width:52,height:52};
 // Keep the underlying surface opaque and never animate the status bar with a page.
 syncChrome(el);
 el.style.transformOrigin='center';
 const layers=[],cleanup=[];
 const tween=(node,frames,duration,easing='cubic-bezier(.22,.74,.24,1)')=>{
  if(reduced.matches||!node.animate)return;
  const level=inventory[route]||inventory[previousRoute]||['order','settings'].includes(route)||['order','settings'].includes(previousRoute)?0:+root.dataset.fault||0;
  // Simulated frame skips. Never stall pointer input, timers or order submission.
  const a=node.animate(frames,{duration:duration+level*30,easing:level?'steps('+[0,16,10,6,4][level]+', end)':easing,fill:'both'});
  layers.push(a);animations.push(a);p.push(a.finished.catch(()=>{}));
 };
 if(old&&old!==el&&kind!=='instant'){
  el.inert=true;
  const returning=kind==='home'||kind==='back'||kind==='unlock';
  if(returning){old.style.zIndex='2';el.style.zIndex='1'}
  const ease='cubic-bezier(.32,.08,.18,1)';
  const rect=stage.getBoundingClientRect();
  const x=source.x-rect.x-rect.width*.5,y=source.y-rect.y-rect.height*.5;
  const mini=`translate3d(${x}px,${y}px,0) scale(${Math.max(.18,Math.min(.94,source.width/rect.width))})`;
  const full='translate3d(0,0,0) scale(1)';
  const start=carry||full;
  old.style.transformOrigin=el.style.transformOrigin='center';
  if(kind==='toPiano'||kind==='fromPiano'){
   const d=kind==='toPiano'?1:-1;
   tween(old,[{transform:start},{transform:'translateX('+(d*52)+'%)'}],328,ease);
   tween(el,[{transform:'translateX('+(-d*100)+'%)'},{transform:full}],328,ease)
  }else if(kind==='unlock'){
   for(const node of old.querySelectorAll('.lock-clock,.lock-bottom')){
    const css=getComputedStyle(node);
    tween(node,[{transform:css.transform,opacity:css.opacity},{transform:'translateY(-42cqw)',opacity:0}],240)
   }
   tween(old,[{opacity:1},{opacity:0}],280);
   if(!el._skipSetup)for(const node of el.querySelectorAll('.apps,.page-dots'))tween(node,[{transform:'scale(1.09)'},{transform:full}],370)
  }else if(kind==='push'||kind==='back'){
   const push=kind==='push',dir=push?1:-1;
   const shop=route==='order'||previousRoute==='order',big=push?old:el,small=push?el:old;
   const art=shop&&detail>=2&&big.querySelectorAll('.look .cut .printFrame')[detail];
   const thumb=shop&&small.querySelector('.selectedTee .printFrame');
   const to=thumb&&thumb.getBoundingClientRect();
   const shared=art&&to.width>0&&to.top>=rect.top+rect.height*.07&&to.bottom<rect.bottom;
   const largeBox=shared&&big.querySelector('.look').getBoundingClientRect();const ms=shared?410:285;
   // Pages keep their opaque, full-bleed backgrounds. Only the contents move.
   old.style.zIndex='1';el.style.zIndex='2';
   if(carry)tween(old,[{transform:start},{transform:full}],ms);
   tween(el,[{opacity:0},{opacity:0,offset:.21},{opacity:1,offset:.77},{opacity:1}],ms,'linear');
   const bits=[...old.children].filter(n=>!n.classList.contains('status'));
   for(const node of bits)tween(node,[{opacity:1,transform:'none'},{opacity:0,transform:`translate3d(${-dir*5}cqw,0,0)`}],ms*.47,'ease-out');
   for(const node of el.children){
    if(node.classList.contains('status')||node.hidden)continue;
    tween(node,[{opacity:0,transform:`translate3d(${dir*6}cqw,0,0)`},{opacity:0,offset:.36},{opacity:1,transform:'none'}],ms,'cubic-bezier(.15,.55,.31,1)')
   }
   if(shared){
    const from=largeBox,large=art.cloneNode(true),img=large.firstElementChild;
    const sourceImg=getComputedStyle(art.firstElementChild);large.querySelector('.air')?.remove();
    large.classList.add('transfer4');large.style.cssText=`position:absolute;z-index:5;pointer-events:none;clip-path:none;left:${from.left-rect.left}px;top:${from.top-rect.top}px;width:${from.width}px;height:${from.height}px;transform-origin:0 0`;
    img.style.transformOrigin=sourceImg.transformOrigin;img.style.left=sourceImg.left;
    stage.append(large);
    const smallPose=`translate3d(${to.left-from.left}px,${to.top-from.top}px,0) scale(${to.width/from.width},${to.height/from.height})`;
    const poses=[{transform:full,borderRadius:'0%'},{transform:smallPose,borderRadius:'16%'}];
    const crop=[{transform:sourceImg.transform},{transform:'none'}];
    for(const node of [thumb,art])tween(node,[{opacity:0},{opacity:0}],ms);
    tween(large,push?poses:poses.reverse(),ms,'cubic-bezier(.28,.04,.16,1)');
    if(detail===3)tween(img,push?crop:crop.reverse(),ms)
    cleanup.push(()=>large.remove())
   }

  }else if(kind==='photo-next'||kind==='photo-prev'){
   tween(el,[{opacity:0},{opacity:1}],100)
  }else if(kind==='home'){
   tween(old,[{transform:start,opacity:1},{transform:mini,opacity:0}],308,'cubic-bezier(.36,.03,.19,1)');
   tween(el,[{transform:'scale(1.067)'},{transform:full}],323)
  }else{
   tween(old,[{transform:start},{transform:'scale(1.065)'}],335);
   tween(el,[{transform:mini,opacity:.08},{transform:'scale(.96)',opacity:1,offset:.77},{transform:full,opacity:1}],335);
  }
 }
 function releaseLayers(){cleanup.forEach(fn=>fn());for(const a of layers)a.cancel();animations=animations.filter(a=>!layers.includes(a))}

 Promise.all(p).then(()=>{releaseLayers();if(serial!==navVersion)return;stage.querySelectorAll('.view').forEach(v=>{if(v!==el)clearView(v);});el.inert=S.asleep||S.off||!overlay.hidden;let focus=el.querySelector('h2[tabindex]');if(kind==='home')focus=el.querySelector(`.apps [data-app=${appRoute(previousRoute)}]`);if(kind==='back'&&route==='photos')focus=el.querySelector(`[data-photo="${S.photo}"]`);if(kind==='back'&&route==='shows')focus=el.querySelector(`[data-show="${S.show}"]`);focus?.focus({preventScroll:true});});
}
function bindSlider(track){if(!track)return;const thumb=track.querySelector('.slider-thumb'),label=track.querySelector('.slider-label');let start=0,pos=0,id=null,fallback=null;
 const max=()=>Math.max(1,track.clientWidth-thumb.offsetWidth-8);
 const set=x=>{pos=Math.max(0,Math.min(max(),x));thumb.style.transform=`translateX(${pos}px)`;label.style.opacity=String(1-pos/max());thumb.setAttribute('aria-valuenow',String(Math.round(pos/max()*100)));};
 const reset=()=>{track.classList.remove('dragging');const old=pos;pos=0;thumb.style.transform='translateX(0)';label.style.opacity='1';thumb.setAttribute('aria-valuenow','0');animate(thumb,[{transform:`translateX(${old}px)`},{transform:'translateX(0)'}],T.sliderReturn);};
 const detach=()=>{fallback?.();fallback=null;};
 gestureAbort=()=>{detach();if(id!==null||pos>0){const held=id;id=null;if(held!==null&&thumb.hasPointerCapture?.(held))thumb.releasePointerCapture?.(held);reset();}};const owner=track.closest('.view');if(owner)owner._abortGesture=gestureAbort;
 const complete=()=>{if(S.asleep||S.off){reset();return;}if(track.dataset.slider==='unlock')unlock();else powerOff();};
 const move=e=>{if(e.pointerId===id)set(e.clientX-start);};
 const end=e=>{if(e.pointerId!==id)return;id=null;detach();track.classList.remove('dragging');pos/max()>=T.unlockThreshold?complete():reset();};
 const cancel=e=>{if(id===null||e.pointerId!==undefined&&e.pointerId!==id)return;id=null;detach();reset();};
 const observeOutside=()=>{document.addEventListener('pointermove',move);document.addEventListener('pointerup',end);document.addEventListener('pointercancel',cancel);fallback=()=>{document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',end);document.removeEventListener('pointercancel',cancel);};};
 thumb.addEventListener('pointerdown',e=>{if(e.button!==0||id!==null)return;(thumb.getAnimations?.()||[]).forEach(a=>a.cancel());track.classList.add('dragging');id=e.pointerId;start=e.clientX-pos;try{if(!thumb.setPointerCapture)throw Error();thumb.setPointerCapture(id);}catch{observeOutside();}e.preventDefault();});
 thumb.addEventListener('pointermove',move);thumb.addEventListener('pointerup',end);
 thumb.addEventListener('pointercancel',cancel);thumb.addEventListener('lostpointercapture',cancel);
 thumb.addEventListener('keydown',e=>{if(['ArrowRight','ArrowLeft','Home','End','Enter',' '].includes(e.key))e.preventDefault();if(e.key==='ArrowRight')set(pos+max()/10);if(e.key==='ArrowLeft')set(pos-max()/10);if(e.key==='Home')set(0);if(e.key==='End')set(max());if(e.key==='Enter'||e.key===' ')complete();});
}
function clearRecentPointer(){
 const p=recentPointer;recentPointer=null;clearTimeout(recentHold);recentHold=0;
 if(recentOutside){recentOutside=false;document.removeEventListener('pointermove',moveRecentGesture);document.removeEventListener('pointerup',finishRecentGesture);document.removeEventListener('pointercancel',abortRecentGesture);}
 try{if(p&&overlay.hasPointerCapture?.(p.id))overlay.releasePointerCapture?.(p.id);}catch{}
 return p;
}
function cancelRecentGesture(){const p=clearRecentPointer();if(p){recentSuppressUntil=performance.now()+350;const strip=overlay.querySelector('.recent-strip');if(strip)strip.style.transform=`translateX(-${recentPage*100}%)`;}}
function hideOverlay(animated=false){
 if(overlay.hidden){root.dataset.recents='closed';return;}
 if(overlayClosing&&animated)return;
 overlayClosing=true;const version=++overlayVersion,restore=modalReturn;modalReturn=null;
 cancelRecentGesture();gestureAbort();gestureAbort=currentView?._abortGesture||(()=>{});
 const child=overlay.firstElementChild,isRecent=overlay.dataset.kind==='recents';root.dataset.recents='closed';
 const clear=()=>{if(version!==overlayVersion)return;overlay.hidden=true;overlay.innerHTML='';overlay.dataset.kind='';overlayClosing=false;stage.inert=S.asleep||S.off;if(currentView)currentView.inert=S.asleep||S.off;if(restore?.isConnected&&!S.asleep&&!S.off)restore.focus({preventScroll:true});};
 if(animated&&child){animate(child,isRecent?[{transform:'translateY(0)',opacity:1},{transform:'translateY(100%)',opacity:.7}]:[{opacity:1},{opacity:0}],isRecent?T.recentTray:T.shutdownSheet).then(clear);}else clear();
}
function recentMarkup(){
 const count=S.recent.length,pages=Math.max(1,Math.ceil(count/4));recentPage=Math.min(recentPage,pages-1);
 const rows=Array.from({length:pages},(_,page)=>`<div class="recent-page apps" aria-hidden="${page!==recentPage}" ${page!==recentPage?'inert':''}>${S.recent.slice(page*4,page*4+4).map(k=>`<div class="recent-item" data-recent-item="${k}">${app(k)}${recentEditing?`<button class="recent-remove" data-recent-remove="${k}" aria-label="Закрыть ${names[k]}">−</button>`:''}</div>`).join('')}</div>`).join('');
 return `<div class="recent-toolbar"><strong>Последние</strong><button data-action="recent-edit" aria-pressed="${recentEditing}" ${!count?'disabled':''}>${recentEditing?'Готово':'Изменить'}</button><button class="recent-close" data-action="close-overlay" aria-label="Закрыть меню приложений">×</button></div><div class="recent-viewport">${count?`<div class="recent-strip" style="transform:translateX(-${recentPage*100}%)">${rows}</div>`:'<p class="recent-empty">Здесь появятся открытые приложения</p>'}</div><div class="recent-footer"><button data-recent-page="-1" aria-label="Предыдущие приложения" ${recentPage===0?'disabled':''}>‹</button><span role="status">${recentEditing?'Минус — закрыть приложение':count?'Удерживай иконку для закрытия':'Открой приложение на главном экране'}</span><button data-recent-page="1" aria-label="Следующие приложения" ${recentPage>=pages-1?'disabled':''}>›</button></div>`;
}
function drawRecents(){const tray=overlay.querySelector('.recent-tray');if(!tray)return;tray.classList.toggle('is-editing',recentEditing);tray.innerHTML=recentMarkup();}
function pageRecents(delta){if(overlayClosing)return;const max=Math.max(0,Math.ceil(S.recent.length/4)-1),next=Math.max(0,Math.min(max,recentPage+delta));const old=recentPage;recentPage=next;drawRecents();const strip=overlay.querySelector('.recent-strip');if(strip&&next!==old)animate(strip,[{transform:`translateX(-${old*100}%)`},{transform:`translateX(-${next*100}%)`}],210);overlay.querySelector('.recent-page:not([inert]) .app')?.focus({preventScroll:true});}
function editRecents(){if(overlayClosing)return;recentEditing=!recentEditing;drawRecents();overlay.querySelector('[data-action=recent-edit]')?.focus({preventScroll:true});}
function closeRecent(key){
 if(!S.recent.includes(key)||overlayClosing)return;
 S.recent=S.recent.filter(k=>k!==key);
 if(appRoute(S.route)===key)transition('home','instant');
 if(key==='music'){haltAudio();clearTimeout(playerTimer);musicView?.remove();musicView=null;}
 
 drawRecents();const viewport=overlay.querySelector('.recent-viewport');if(viewport)animate(viewport,[{opacity:.55,transform:'translateY(3px)'},{opacity:1,transform:'none'}],150);
 overlay.querySelector('[data-recent-remove], [data-action=recent-edit]:not([disabled]), [data-action=close-overlay]')?.focus({preventScroll:true});announce(names[key]+' закрыто. Сохранения оставлены.');
}
function recents(){
 if(S.asleep||S.off||S.route==='lock')return;
 if(!overlay.hidden){hideOverlay(true);return;}
 
 settleViews();modalReturn=document.activeElement;gestureAbort();stage.inert=true;overlayClosing=false;++overlayVersion;recentPage=0;recentEditing=false;
 overlay.hidden=false;overlay.dataset.kind='recents';root.dataset.recents='open';overlay.innerHTML='<div class="recent-tray" role="dialog" aria-modal="true" aria-label="Последние приложения"></div>';drawRecents();
 animate(overlay.firstElementChild,[{transform:'translateY(100%)',opacity:.7},{transform:'translateY(0)',opacity:1}],T.recentTray);
 overlay.querySelector('.app, [data-action=close-overlay]')?.focus({preventScroll:true});
}
overlay.addEventListener('pointerdown',e=>{
 if(overlay.dataset.kind!=='recents'||overlayClosing||e.button!==0||recentPointer||!e.target.closest('.recent-viewport'))return;
 recentPointer={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,moved:false};
 try{if(!overlay.setPointerCapture)throw Error('No pointer capture');overlay.setPointerCapture(e.pointerId);}catch{recentOutside=true;document.addEventListener('pointermove',moveRecentGesture);document.addEventListener('pointerup',finishRecentGesture);document.addEventListener('pointercancel',abortRecentGesture);}
 if(e.target.closest('[data-app]')&&!recentEditing)recentHold=setTimeout(()=>{if(!recentPointer||recentPointer.moved)return;recentSuppressUntil=performance.now()+500;recentPointer.held=true;recentEditing=true;drawRecents();announce('Режим закрытия приложений');},480);
});
function moveRecentGesture(e){const p=recentPointer;if(!p||p.id!==e.pointerId||p.held)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;if(Math.hypot(dx,dy)>8){clearTimeout(recentHold);p.moved=true;}p.dx=dx;if(!p.moved)return;const strip=overlay.querySelector('.recent-strip');if(strip){const max=Math.ceil(S.recent.length/4)-1,edge=(recentPage===0&&dx>0)||(recentPage===max&&dx<0);strip.style.transform=`translateX(calc(-${recentPage*100}% + ${dx*(edge?.18:1)}px))`;}}
function endRecentGesture(e,cancel=false){const p=recentPointer;if(!p||p.id!==e.pointerId)return;clearRecentPointer();if(p.moved||p.held||cancel)recentSuppressUntil=performance.now()+350;if(p.moved&&!p.held){if(!cancel&&Math.abs(p.dx)>44)pageRecents(p.dx<0?1:-1);else drawRecents();}}
function finishRecentGesture(e){endRecentGesture(e);}
function abortRecentGesture(e){endRecentGesture(e,true);}
overlay.addEventListener('pointermove',moveRecentGesture);overlay.addEventListener('pointerup',finishRecentGesture);overlay.addEventListener('pointercancel',abortRecentGesture);overlay.addEventListener('lostpointercapture',abortRecentGesture);
function shutdown(){hideOverlay();modalReturn=document.activeElement;stage.inert=true;overlay.hidden=false;overlay.dataset.kind='shutdown';overlay.innerHTML=`<div class="shutdown" role="dialog" aria-label="Выключение телефона" aria-modal="true">${slider('off','Выключить')}<button class="ui-btn" data-action="close-overlay">Отменить</button></div>`;bindSlider(overlay.querySelector('[data-slider]'));animate(overlay.firstElementChild,[{opacity:0,transform:'translateY(-14px)'},{opacity:1,transform:'translateY(0)'}],T.shutdownSheet);overlay.querySelector('[role=slider]').focus();}
function sleep(duration=T.sleep){document.activeElement?.blur();currentView?._stopFX?.();if(!S.asleep&&S.route!=='lock')S.resumeRoute=S.route;sound('lock');feedback.haptic('hardware');root.querySelector('.blackout').style.transitionDuration=(reduced.matches?0:duration)+'ms';gestureAbort();clearTimeout(bootTimer);root.querySelector('.boot').hidden=true;hideOverlay();settleViews();++navVersion;hud.classList.remove('visible');toast.classList.remove('visible');S.asleep=true;root.dataset.asleep='true';stage.inert=true;announce('Экран выключен');}
function wake(){sound('wake');feedback.haptic('hardware');root.querySelector('.blackout').style.transitionDuration=(reduced.matches?0:T.wake)+'ms';S.asleep=false;root.dataset.asleep='false';stage.inert=false;transition('lock','instant');animate(stage,[{opacity:.15},{opacity:1}],T.wake);announce('Экран включён. Заблокировано.');}
function powerOff(){haltAudio();clearTimeout(playerTimer);if(musicView){if(currentView===musicView)currentView=null;musicView.remove();musicView=null;}S.off=true;root.dataset.off='true';sleep(T.powerOff);S.resumeRoute='home';announce('Телефон выключен. Удерживайте верхнюю кнопку для включения.');}
function boot(){feedback.haptic('hardware');S.booting=true;S.off=false;S.asleep=false;root.dataset.off='false';root.dataset.asleep='false';stage.inert=false;const b=root.querySelector('.boot');b.hidden=false;bootTimer=setTimeout(()=>{S.booting=false;b.hidden=true;transition('lock','instant');announce('Телефон включён');},reduced.matches?0:T.bootPreview);}
function hudShow(kind,changed=true){if(S.asleep||S.off)return;clearTimeout(hudTimer);hud.dataset.kind=kind;hud.querySelector('strong').textContent=kind==='ring'?(S.ringSilent?'Без звука':'Звонок включён'):'Звуки кнопок';hud.querySelector('.hud-glyph').innerHTML=S.ringSilent||!S.volume?'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M2 9h4l5-5v16l-5-5H2Z"/><path d="M15 9l6 6m0-6-6 6" stroke="#c93429" stroke-width="2.5" stroke-linecap="round"/></svg>':glyph('volume');const bars=[...hud.querySelectorAll('i')];bars.forEach((b,i)=>b.classList.toggle('on',i<S.volume));hud.classList.add('visible');if(changed&&kind==='volume')animate(hud.querySelector('.hud-glyph'),[{opacity:.65},{opacity:1}],T.volumeTick);hudTimer=setTimeout(()=>hud.classList.remove('visible'),T.hudIdle);}
window.mountHighSwagShell(root,(key,e)=>{
 if(key==='home'&&sculpt.leave(e.kind==='hold')){clearTimeout(switchDelay);hits=[];return}
 if(key==='power')cash.reset();if(panel&&(key==='home'||key==='power')){settle4(false,key==='power');if(key==='home')return}
 if(root.dataset.intro==='true'||S.booting)return;
 if(S.off){if(key==='power'&&e.kind==='hold')boot();return;}
 if(key==='up'||key==='down'){feedback.haptic('hardware');const old=S.volume;S.volume=Math.max(0,Math.min(T.volumeSteps,S.volume+(key==='up'?1:-1)));root.dataset.volume=String(S.volume);pref.set("volume",S.volume);syncLevels();const knob=pane.querySelector('[data-level=volume]');if(knob){knob.value=S.volume;knob.parentNode.style.setProperty('--level',S.volume*6.25+'%')}hudShow('volume',old!==S.volume);if(S.volume===0)feedback.cancel();else sound();if(e.kind!=='repeat')announce('Громкость звуков интерфейса '+S.volume+' из '+T.volumeSteps);return;}
 if(key==='mute'){S.ringSilent=!S.ringSilent;root.dataset.muted=String(S.ringSilent);pref.set('muted',S.ringSilent);syncLevels();syncMuteSwitch();if(S.ringSilent)feedback.cancel();else sound('ringer');if(typeof navigator.vibrate==='function'||!('switch' in root.querySelector('[data-hs4s-key=mute]')))feedback.haptic('mute');hudShow('ring');announce(S.ringSilent?'Беззвучный режим. Громкость музыки сохранена.':'Режим звонка');return;}
 if(key==='power'){if(e.kind==='hold'){if(S.asleep)wake();else{feedback.haptic('hardware');sound()}shutdown();}else S.asleep?wake():sleep();return;}
 if(key==='home'){
  if(loose)return;
  if(S.asleep){wake();return;}
  if(e.kind==='hold'){notify('Голосовой помощник не подключён');return;}
  if(!overlay.hidden){hideOverlay(true);return;}
  if(S.route==='lock'){unlock();return;}
  if(currentView?._skipSetup){currentView._skipSetup();return}if(e.kind==='double'){const r=S.route;switchDelay=setTimeout(()=>{if(!loose&&!S.off&&!S.asleep&&S.route===r&&overlay.hidden)switcher()},255);return;}
  if(S.route!=='home')transition('home','home');else currentView?._homeDone?.();
 }
});
function unlock(){if(S.asleep||S.off||S.booting||S.route!=='lock')return;if(!pref.get('piano-v2','')&&S.resumeRoute==='home')prepareWalk();sound('wake');feedback.haptic('hardware');transition(S.resumeRoute||'home','unlock');}
function zoomPhoto(value,point){currentView?._zoom?.(value,point);}
function nextPhoto(delta){if(S.asleep||S.off||S.booting)return;const n=Math.max(0,Math.min(S.photos.length-1,S.photo+delta));if(n===S.photo)return;S.photo=n;S.zoom=1;S.photoPan={x:0,y:0};transition('photo',delta>0?'photo-next':'photo-prev');}
function bindPhoto(view){playLive(view);
 const box=view.querySelector('.photo-viewer'),img=box.querySelector('.pianoLive')||box.querySelector('img'),points=new Map();
 let initial=null,lastTap=0,lastTapPoint=null,pan={...S.photoPan},base={x:0,y:0},startTime=0,multi=false,dragX=0,settling=0,finishing=false,outside=false;
 const neighbours=[-1,1].map(delta=>{const p=S.photos[S.photo+delta];if(!p)return null;const n=document.createElement('img');n.className='photo-neighbour';n.src=p.url;n.alt='';n.setAttribute('aria-hidden','true');n.draggable=false;box.append(n);return {n,delta};}).filter(Boolean);
 const toolbar=()=>{const b=view.querySelector('[data-action=zoom]');if(b)b.textContent=S.zoom>1?'1×':'2×';};
 const render=()=>{
  const fit=Math.min(box.clientWidth/(img.naturalWidth||1),box.clientHeight/(img.naturalHeight||1));
  const bx=Math.max(0,((img.naturalWidth||1)*fit*S.zoom-box.clientWidth)/2),by=Math.max(0,((img.naturalHeight||1)*fit*S.zoom-box.clientHeight)/2);
  if(img.naturalWidth||img.classList.contains('pianoLive')){pan.x=Math.max(-bx,Math.min(bx,pan.x));pan.y=Math.max(-by,Math.min(by,pan.y));}
  img.style.transform=`translate(${pan.x+dragX}px,${pan.y}px) scale(${S.zoom})`;S.photoPan={...pan};for(const {n,delta}of neighbours){n.style.visibility=S.zoom>1.01?'hidden':'visible';n.style.transform=`translateX(${delta*(box.clientWidth+12)+dragX}px)`;}toolbar();
 };
 const settle=()=>{const from=img.style.transform,old=neighbours.map(({n})=>n.style.transform);dragX=0;render();if(from!==img.style.transform)animate(img,[{transform:from},{transform:img.style.transform}],T.photoReturn);neighbours.forEach(({n},i)=>animate(n,[{transform:old[i]},{transform:n.style.transform}],T.photoReturn));};
 const stopOutside=()=>{if(!outside)return;outside=false;document.removeEventListener('pointermove',movePhoto);document.removeEventListener('pointerup',endPhoto);document.removeEventListener('pointercancel',abortPhoto);};
 const observeOutside=()=>{if(outside)return;outside=true;document.addEventListener('pointermove',movePhoto);document.addEventListener('pointerup',endPhoto);document.addEventListener('pointercancel',abortPhoto);};
 const releasePointers=()=>{const ids=[...points.keys()];points.clear();for(const id of ids)if(box.hasPointerCapture?.(id))box.releasePointerCapture?.(id);};
 const abortPhoto=()=>{++settling;finishing=false;stopOutside();releasePointers();initial=null;lastTap=0;multi=false;settle();};
 gestureAbort=abortPhoto;view._abortGesture=abortPhoto;view._resizeGesture=()=>{abortPhoto();render();};
 img.addEventListener('load',render,{once:true});
 view._zoom=(value,point)=>{const bounds=box.getBoundingClientRect(),q=point?{x:point.x-bounds.x-bounds.width/2,y:point.y-bounds.y-bounds.height/2}:{x:0,y:0},ratio=value/S.zoom,old=img.style.transform;pan=value===1?{x:0,y:0}:{x:q.x-(q.x-pan.x)*ratio,y:q.y-(q.y-pan.y)*ratio};S.zoom=value;dragX=0;lastTap=0;render();animate(img,[{transform:old||'none'},{transform:img.style.transform}],T.photoZoom);};render();
 box.addEventListener('pointerdown',e=>{
  if(e.button!==0||points.size>=2||finishing)return;
  e.preventDefault();
   [img,...neighbours.map(x=>x.n)].forEach(el=>(el.getAnimations?.()||[]).forEach(a=>a.finish()));
   points.set(e.pointerId,{x:e.clientX,y:e.clientY});try{if(!box.setPointerCapture)throw Error();box.setPointerCapture(e.pointerId);}catch{observeOutside();}
  if(points.size===1){initial={x:e.clientX,y:e.clientY};base={...pan};startTime=performance.now();multi=false;dragX=0;}
  else{
   multi=true;lastTap=0;dragX=0;const a=[...points.values()];
   initial={distance:Math.max(1,Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)),zoom:S.zoom,mid:{x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2},pan:{...pan}};render();
  }
 });
  function movePhoto(e){
  if(!points.has(e.pointerId))return;points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(points.size===2&&initial?.distance){
   const a=[...points.values()],bounds=box.getBoundingClientRect();
   const mid={x:(a[0].x+a[1].x)/2-bounds.x-bounds.width/2,y:(a[0].y+a[1].y)/2-bounds.y-bounds.height/2};
   S.zoom=Math.max(1,Math.min(3,initial.zoom*Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)/initial.distance));
   const ratio=S.zoom/initial.zoom;
   pan={x:mid.x-(initial.mid.x-bounds.x-bounds.width/2-initial.pan.x)*ratio,y:mid.y-(initial.mid.y-bounds.y-bounds.height/2-initial.pan.y)*ratio};render();
  }else if(points.size===1&&initial?.x!=null){
   const dx=e.clientX-initial.x,dy=e.clientY-initial.y;
   if(S.zoom>1.01){pan={x:base.x+dx,y:base.y+dy};render();}
   else if(!multi&&Math.abs(dx)>Math.abs(dy)*1.3){const edge=(dx>0&&S.photo===0)||(dx<0&&S.photo===S.photos.length-1);dragX=dx*(edge?T.photoEdgeResistance:1);render();}
  }
  }
  function endPhoto(e){
  if(!points.has(e.pointerId))return;
   const start=initial,had=points.size;points.delete(e.pointerId);if(!points.size)stopOutside();
  if(had===1&&start?.x!=null&&!multi){
   const dx=e.clientX-start.x,dy=e.clientY-start.y;
   if(S.zoom<=1.01&&Math.abs(dx)>T.photoSwipeThreshold&&Math.abs(dx)>Math.abs(dy)*1.3){
    const delta=dx<0?1:-1;
    if(S.photo+delta>=0&&S.photo+delta<S.photos.length){initial=null;finishing=true;const ticket=++settling,from=img.style.transform,olds=neighbours.map(({n})=>n.style.transform);dragX=-delta*(box.clientWidth+12);render();Promise.all([animate(img,[{transform:from},{transform:img.style.transform}],T.photoReturn),...neighbours.map(({n},i)=>animate(n,[{transform:olds[i]},{transform:n.style.transform}],T.photoReturn))]).then(()=>{if(ticket===settling&&currentView===view&&!S.asleep&&!S.off)nextPhoto(delta);});return;}
   }
   if(Math.hypot(dx,dy)<8&&performance.now()-startTime<280){
    const now=performance.now(),near=lastTapPoint&&Math.hypot(e.clientX-lastTapPoint.x,e.clientY-lastTapPoint.y)<32;
    if(lastTap&&near&&now-lastTap<T.photoDoubleWindow){zoomPhoto(S.zoom>1?1:T.photoDoubleZoom,{x:e.clientX,y:e.clientY});lastTap=0;initial=null;multi=false;toolbar();return;}
    else{lastTap=now;lastTapPoint={x:e.clientX,y:e.clientY};}
   }else lastTap=0;
  }
  if(points.size){initial={...[...points.values()][0]};base={...pan};}
  else{initial=null;multi=false;settle();}
  toolbar();
  }
  box.addEventListener('pointermove',movePhoto);box.addEventListener('pointerup',endPhoto);
 box.addEventListener('pointercancel',abortPhoto);box.addEventListener('lostpointercapture',e=>{if(points.has(e.pointerId))abortPhoto();});
 box.addEventListener('dragstart',e=>e.preventDefault());
 box.addEventListener('dblclick',e=>e.preventDefault());
}
let press=null,blockedClick=null;
const releasePress=()=>{press?.el.classList.remove('is-pressed');press=null;};
root.addEventListener('pointerdown',e=>{if(e.button!==0)return;const el=e.target.closest('button,a');if(!el||el.hasAttribute('data-hs4s-key'))return;releasePress();blockedClick=null;press={el,x:e.clientX,y:e.clientY,cancelled:false,id:e.pointerId};el.classList.add('is-pressed');},true);
root.addEventListener('pointermove',e=>{if(!press||press.id!==e.pointerId)return;const r=press.el.getBoundingClientRect();if(Math.hypot(e.clientX-press.x,e.clientY-press.y)>9||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){press.cancelled=true;press.el.classList.remove('is-pressed');}},true);
root.addEventListener('pointerup',e=>{if(press?.id===e.pointerId){blockedClick=press.cancelled?press.el:null;releasePress();}},true);
root.addEventListener('pointercancel',()=>{blockedClick=press?.el;releasePress();},true);
document.addEventListener('pointerup',e=>{if(press?.id===e.pointerId){blockedClick=press.el;releasePress();}});
root.addEventListener('click',e=>{const b=e.target.closest('button,a');if(b&&e.detail!==0&&b===blockedClick){e.preventDefault();e.stopImmediatePropagation();blockedClick=null;}},true);
const cancelPress=()=>{blockedClick=press?.el||blockedClick;releasePress();};window.addEventListener('blur',cancelPress);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelPress();});window.addEventListener('resize',cancelPress);root.addEventListener('lostpointercapture',cancelPress,true);
root.addEventListener('click',e=>{
 const b=e.target.closest('button,a');if(!b||b.disabled||b.closest('.view')?.inert)return;
 if(b.hasAttribute('data-guide')){prepareWalk();transition('home','home');return}
 if(!b.hasAttribute('data-hs4s-key')&&!['unlock','sounds','haptics','test-sound'].includes(b.dataset.action)){sound();feedback.haptic();}
 if(['telegram','vk'].includes(b.dataset.app)){window.open(b.dataset.app==='telegram'?'https://t.me/highswag':'https://vk.com/highswxg','_blank','noopener,noreferrer');return;}
 if(b.dataset.wall){wallpaper=b.dataset.wall;root.dataset.wall=wallpaper;pref.set('hs27-wall',wallpaper);refreshWall();return;}

 if(b.dataset.action==='sounds'){root.dataset.sounds=String(root.dataset.sounds!=='true');pref.set('sounds',root.dataset.sounds);b.setAttribute('aria-checked',root.dataset.sounds);const sw=b.querySelector('.switch');sw.classList.toggle('on',root.dataset.sounds==='true');sw.textContent=root.dataset.sounds==='true'?'ВКЛ':'ВЫКЛ';if(root.dataset.sounds==='true')sound();else feedback.cancel();feedback.haptic();return;}
 if(b.dataset.action==='haptics'){root.dataset.haptics=String(root.dataset.haptics!=='true');pref.set('haptics',root.dataset.haptics);b.setAttribute('aria-checked',root.dataset.haptics);const sw=b.querySelector('.switch');sw.classList.toggle('on',root.dataset.haptics==='true');sw.textContent=root.dataset.haptics==='true'?'ВКЛ':'ВЫКЛ';syncMuteSwitch();if(root.dataset.haptics==='true')feedback.haptic('hardware');else feedback.cancel();sound();return;}
 if(b.dataset.action==='test-sound'){if(root.dataset.sounds!=='true')notify('Включи звуки интерфейса выше');else if(S.ringSilent)notify('Выключи беззвучный режим боковым переключателем');else if(!S.volume)notify('Добавь громкость боковой кнопкой +');else{sound('wake');notify('Проверка звука. Проверь также громкость своего устройства.');}return;}
 if(b.dataset.copy){copyHandle(b.dataset.copy,b);return;}
 if(b.closest('.recent-tray')){if(overlayClosing)return;if(b.dataset.app&&(performance.now()<recentSuppressUntil||recentEditing)){e.preventDefault();return;}if(b.dataset.recentRemove){closeRecent(b.dataset.recentRemove);return;}if(b.dataset.recentPage){pageRecents(Number(b.dataset.recentPage));return;}if(b.dataset.action==='recent-edit'){editRecents();return;}}
 if(b.dataset.app){if(inventory[b.dataset.app]){detail=0;guiding=false}const rect=(b.querySelector('.tile')||b).getBoundingClientRect();hideOverlay();transition(b.dataset.app,'open',{x:rect.x+rect.width/2,y:rect.y+rect.height/2,width:rect.width,height:rect.width});return;}
 if(b.dataset.back){goBack(b.dataset.back);return;}

 if(b.dataset.show!=null){S.show=Number(b.dataset.show);transition('show-detail','push');return;}
 if(b.dataset.photo!=null){S.photo=Number(b.dataset.photo);S.zoom=1;S.photoPan={x:0,y:0};const r=b.getBoundingClientRect();const origin={x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height};transition('photo','open',origin);return;}
 if(b.dataset.tab){S.tab=b.dataset.tab;const tabs=stage.querySelector('.tabs');tabs.style.setProperty('--tab-x',S.tab==='archive'?'100%':'0%');tabs.querySelectorAll('[data-tab]').forEach(t=>{t.setAttribute('aria-selected',String(t.dataset.tab===S.tab));t.tabIndex=t.dataset.tab===S.tab?0:-1;});const list=stage.querySelector('#show-list');list.setAttribute('aria-labelledby',S.tab+'-tab');list.innerHTML=showList();list.scrollTop=0;animate(list,[{opacity:.4,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],160);return;}
 switch(b.dataset.action){case'unlock':unlock();break;case'catalog':transition('catalog','push');break;case'close-overlay':hideOverlay(true);break;case'zoom':zoomPhoto(S.zoom>1?1:T.photoDoubleZoom);break;case'prev-photo':nextPhoto(-1);break;case'next-photo':nextPhoto(1);break;}
});
overlay.addEventListener('click',e=>{if(e.target===overlay)hideOverlay(true);});
root.addEventListener('keydown',e=>{if(S.asleep||S.off||S.booting||root.dataset.intro==='true')return;if(S.route==='photo'&&overlay.hidden&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();nextPhoto(e.key==='ArrowRight'?1:-1);}if(e.key==='Escape'){if(!overlay.hidden)hideOverlay(true);else if(S.route==='photo')transition('photos','back');else if(S.route==='order')goBack(product);else if(!['home','lock','catalog','show-detail'].includes(S.route))goBack('home');else if(['catalog','show-detail'].includes(S.route))transition(S.route==='catalog'?'music':'shows','back');}if(e.target.matches('[role=tab]')&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const next=stage.querySelector(`[data-tab=${S.tab==='archive'?'upcoming':'archive'}]`);next.click();next.focus();}if(!overlay.hidden&&overlay.dataset.kind==='recents'&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();pageRecents(e.key==='ArrowRight'?1:-1);}if(!overlay.hidden&&e.key==='Tab'){const list=[...overlay.querySelectorAll('button:not([disabled]),input,[tabindex="0"]')].filter(el=>!el.closest('[inert]'));if(e.shiftKey&&document.activeElement===list[0]){e.preventDefault();list.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===list.at(-1)){e.preventDefault();list[0].focus();}}});
async function copyHandle(value,button){try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(value);if(button.isConnected)notify(button.hasAttribute('data-summary')?'Выбор скопирован':'Ник скопирован');}catch{if(S.asleep||S.off)return;hideOverlay();modalReturn=button;stage.inert=true;overlay.hidden=false;overlay.dataset.kind='copy';overlay.innerHTML=`<div class="copy-sheet" role="dialog" aria-modal="true" aria-label="Скопировать"><p>Выделите и скопируйте текст</p><input readonly value="${E(value)}" aria-label="Ник"><button class="ui-btn" data-action="close-overlay">Готово</button></div>`;const input=overlay.querySelector('input');input.focus();input.select();}}
let today='';function refreshClock(){const t=time();root.querySelectorAll('[data-time]').forEach(e=>{if(t!==e.textContent)e.textContent=t});const d=new Date(),key=d.toLocaleDateString('en-CA');if(today===key)return;today=key;root.querySelectorAll('[data-date]').forEach(e=>e.textContent=d.toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'}));root.querySelectorAll('.icon-shows').forEach(e=>e.innerHTML=icon('shows')+`<span class="calendar-day">${d.getDate()}</span>`);root.querySelectorAll('.calendar-empty').forEach(e=>e.textContent=d.getDate());if(S.route==='shows'&&currentView){currentView.querySelector('#show-list').innerHTML=showList();}}
window.addEventListener('resize',()=>{cancelRecentGesture();if(overlay.dataset.kind==='recents')drawRecents();gestureAbort();currentView?._resizeGesture?.();});
const motionChanged=()=>{if(reduced.matches){++navVersion;settleViews();if(overlayClosing)hideOverlay();}};
if(reduced.addEventListener)reduced.addEventListener('change',motionChanged);else reduced.addListener?.(motionChanged);
window.addEventListener('blur',()=>{feedback.suspend();cancelRecentGesture();gestureAbort();});document.addEventListener('visibilitychange',()=>{root.classList.toggle('is-hidden',document.hidden);if(document.hidden){feedback.suspend();cancelRecentGesture();gestureAbort();}else refreshClock();});
const clockTimer=setInterval(()=>{if(!document.hidden)refreshClock();},1000);
window.addEventListener('pagehide',e=>{feedback.suspend();cancelRecentGesture();gestureAbort();if(e.persisted)return;clearInterval(clockTimer);clearTimeout(bootTimer);clearTimeout(hudTimer);clearTimeout(toastTimer);clearTimeout(playerTimer);feedback.destroy();});
root.dataset.wall=wallpaper;root.dataset.sounds=pref.get('sounds','true');root.dataset.haptics=pref.get('haptics','true');S.volume=Math.max(0,Math.min(16,Number(pref.get('volume','9'))||0));S.ringSilent=pref.get('muted','false')==='true';root.dataset.volume=String(S.volume);root.dataset.muted=String(S.ringSilent);syncMuteSwitch();root.dataset.asleep='false';root.dataset.off='false';
mountKeys();const homeKey=root.querySelector('[data-hs4s-key=home]');
root.addEventListener('pointerdown',e=>{if(!homeKey.contains(e.target)){hits=[];clearTimeout(switchDelay)}},true);const tick=document.createElement('input');tick.type='checkbox';tick.setAttribute('switch','');tick.tabIndex=-1;tick.setAttribute('aria-hidden','true');tick.style.cssText='position:absolute;width:1px;height:1px;opacity:0;pointer-events:none';
if('switch' in tick&&!navigator.vibrate){homeKey.after(tick);tick.addEventListener('click',e=>e.stopPropagation())}
homeKey.addEventListener('pointerup',e=>{
 if(e.pointerType!=='touch'||S.off||S.booting||root.dataset.haptics!=='true'||!root.classList.contains('is-home-down'))return;
 if(tick.isConnected)tick.click();
 else if(!homeVibrated) feedback.haptic('hardware');
});
// The two panels and the lens are local to this phone. No device permissions.
const display=root.querySelector('.hs4s-display');
const icons={
 camera:'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M3 6h4l2-3h6l2 3h4q2 0 2 2v11q0 2-2 2H3q-2 0-2-2V8q0-2 2-2M12 8a5.2 5.2 0 1 0 .01 0M12 10a3.2 3.2 0 1 1-.01 0M19 8v2h2V8z"/>',
 wifi:'<path d="M2 8q10-8 20 0M5 12q7-6 14 0M8.5 16q3.5-3 7 0"/><circle cx="12" cy="19.2" r=".7"/>',
 bt:'<path d="M5 6l12 11-6 5V2l6 5L5 18"/>',
 plane:'<path fill="currentColor" stroke="none" d="M22.8 12q0 1.6-3 1.6l-5 .1-5.3 8H7l2.4-8L4 13.4 2.2 16H.7L2 12 .7 8h1.5L4 10.6l5.4-.3L7 2.3h2.5l5.3 8 5 .1q3 0 3 1.6"/>',
 moon:'<path fill="currentColor" stroke="none" d="M21.5 14A10 10 0 0 1 10 2.5 10 10 0 1 0 21.5 14"/>',
 sun:'<circle cx="12" cy="12" r="4.3" fill="currentColor"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/>',
 volume:'<path fill="currentColor" d="M2 9h4l5-5v16l-5-5H2z"/><path d="M15 8q4 4 0 8m3-11q7 7 0 14"/>',
 close:'<path d="M6 6l12 12M6 18L18 6"/>',
 arrow:'<path d="M9 5l7 7-7 7"/>',
 star:'<path d="M12 2l2.8 6.7 7.2.9-5.5 4.7 1.6 7.2L12 18l-6.1 3.5 1.6-7.2L2 9.6l7.2-.9z" fill="currentColor"/>'
};
const glyph=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`;
const ui=document.createElement('div');ui.className='chrome4';
ui.innerHTML=`<button class="lip north" aria-label="Уведомления" aria-expanded="false">${status(true)}</button>
<button class="lip south" aria-label="Пункт управления" aria-expanded="false"></button>
<div class="shade4" hidden></div><section class="pane4" role="dialog" aria-modal="true" hidden></section>
<div class="float4"></div><div class="dimmer"></div>`;
display.append(ui);
const find=s=>ui.querySelector(s),north=find('.north'),south=find('.south'),shade=find('.shade4'),pane=find('.pane4'),float=find('.float4');
const lens=document.createElement('button');lens.className='lens4';lens.setAttribute('aria-label','Вспышка фронтальной камеры');lens.title='Вспышка';root.append(lens);
const burst=document.createElement('div');burst.className='blast4';burst.setAttribute('aria-hidden','true');document.body.append(burst);
let panel='',drag4=null,progress=0,flight=0,busy=false,returnTo=null,flashTime=-5000,eggTime=0;
const opts={wifi:true,bt:false,plane:false,moon:false};
for(const key in opts)opts[key]=pref.get('radio4-'+key,String(opts[key]))==='true';
function syncChrome(page){
 float.replaceChildren();
 const line=page.querySelector('.status');
 north.classList.toggle('white4',!!panel||!!line?.classList.contains('dark'));
 north.classList.toggle('noLine',!line&&!panel);
 south.hidden=S.route==='lock';
}
function syncRadio(){
 for(const key in opts){
  pane.querySelector('[data-pad='+key+']')?.setAttribute('aria-pressed',String(opts[key]));
  ui.dataset[key]=String(opts[key]);
 }
 const carrier=find('.carrier');carrier.querySelector('svg:first-child').style.opacity=opts.plane?0:1;
 carrier.querySelector('svg:nth-child(2)').style.display=opts.wifi?'':'none';
 const value=Number(pref.get('bright4',100));
 find('.dimmer').style.opacity=(100-value)*.007+(opts.moon?.11:0);
}
syncRadio();
const pad=(id,name)=>`<button class="pad4" aria-label="${name}" title="${name}" data-pad="${id}">${glyph(id)}</button>`;
const meter=(id,name,value,max)=>`<label class="bar4" style="--level:${100*value/max}%"><i></i>${glyph(id)}<input type="range" min="0" max="${max}" aria-label="${name}" value="${value}" data-level="${id}"></label>`;
const pill4='<button class="grab4" aria-label="Свернуть" data-pad="hide"></button>';
function refreshPad(){
 updateDock();
 const card=pane.querySelector('.record4');if(!card)return;
 card.querySelector('span').textContent=playing().name;
 card.querySelector('[data-pad=playCut]').setAttribute('aria-label',speaker.paused?'Играть':'Пауза');
 card.querySelector('[data-pad=playCut]').innerHTML=moldIcon(playing().src&&!speaker.paused?'pause':'play',true)
}
for(const ev of ['pause','play','ended','loadedmetadata'])speaker.addEventListener(ev,refreshPad)
function deck(){
 return `${pill4}<div class="deck4">
 <div class="dish4 network">${pad('plane','Авиарежим')}${pad('wifi','Wi-Fi')}${pad('bt','Bluetooth')}${pad('moon','Ночной режим')}</div>
 <div class="dish4 record4"><button class="nowMini" data-pad="music"><img alt="" src="${lucio.art}"><span>${E(playing().name)}</span></button><div class="miniTransport"><button data-pad="prevCut" aria-label="Предыдущий трек">${moldIcon('skip',true)}</button><button data-pad="playCut" aria-label="${playing().src?'Пауза или воспроизведение':'Открыть трек'}">${moldIcon(playing().src&&!speaker.paused?'pause':'play',true)}</button><button data-pad="nextCut" aria-label="Следующий трек">${moldIcon('skip',true)}</button></div></div>
 ${meter('sun','Яркость экрана',Number(pref.get('bright4',100)),100)}${meter('volume','Громкость',S.volume,16)}
 <button class="dish4 cam4" data-pad="camera">${glyph('camera')}Камера</button>
 <button class="dish4 pick4" data-pad="pick" aria-label="Случайный стикер"><img src="${stickers.wave}" alt=""></button>
 </div>`
}
const notices=[
 ['music','Музыка','TRANJIRIO LUCIO','Альбом вышел. Открыть плеер.',lucio.art],
 ['gold','Мерч','MIDAS','Проведи по футболке влево, чтобы рассмотреть принт.',stickers.puppet],
 ['pick','HighSwag','Стикер для тебя','Тапни и посмотри, кто выпал.',stickers.piano]
];
const dismissed=new Set();
function news(){
 return `<header><div>${new Date().toLocaleDateString('ru-RU',{weekday:'long',day:'numeric',month:'long'})}</div><b>Уведомления</b><button aria-label="Очистить все" data-pad="clear">${glyph('close')}</button></header>
 <div class="notes4">${notices.filter(n=>!dismissed.has(n[0])).map(([id,k,a,b,img])=>`<button class="news4 dish4" data-pad="${id}"><img src="${img}" alt=""><span><small>${k}</small><strong>${a}</strong>${b}</span></button>`).join('')}</div>
 <div class="empty4">Уведомлений нет</div>${pill4}`
}
function draw4(x){
 progress=Math.min(1,Math.max(0,x));
 pane.style.transform=`translate3d(0,${(1-progress)*(panel==='news'?-101:101)}%,0)`;
 shade.style.opacity=progress;
}
function mount4(which){
 if(panel||S.off||S.asleep||S.booting||!overlay.hidden||currentView?.inert||!currentView)return false;
 clearTimeout(switchDelay);hits=[];cancelPress();currentView._skipSetup?.();gestureAbort();
 returnTo=document.activeElement;returnTo?.blur();stage.inert=true;panel=which;
 pane.dataset.where=which;pane.setAttribute('aria-label',which==='news'?'Уведомления':'Пункт управления');
 pane.innerHTML=which==='news'?news():deck();syncRadio();syncChrome(currentView);
 pane.hidden=shade.hidden=false;ui.classList.add('isOpen');
 north.tabIndex=south.tabIndex=-1;(which==='news'?north:south).setAttribute('aria-expanded','true');
 draw4(0);return true
}
function settle4(open,immediate=false,after){
 if(!panel)return;
 const token=++flight,t0=performance.now(),a=progress,b=open?1:0;let previous=t0,elapsed4=0;
 const duration=reduced.matches||immediate?0:Math.min(305,125+180*Math.abs(b-a));busy=true;
 function tick4(t){
  if(token!==flight)return;
  elapsed4+=Math.max(0,Math.min(50,t-previous));previous=t;const u=duration?Math.min(1,elapsed4/duration):1;draw4(a+(b-a)*(1-(1-u)**3.4));
  if(u<1){requestAnimationFrame(tick4);return}
  busy=false;
  if(open){pane.querySelector('.grab4').focus({preventScroll:true});feedback.haptic('tap');return}
  panel='';drag4=null;pane.hidden=shade.hidden=true;pane.replaceChildren();ui.classList.remove('isOpen');
  north.tabIndex=south.tabIndex=0;north.setAttribute('aria-expanded','false');south.setAttribute('aria-expanded','false');
  stage.inert=S.off||S.asleep||!overlay.hidden;syncChrome(currentView);
  if(returnTo?.matches('button,a')&&returnTo.isConnected&&!after)returnTo.focus({preventScroll:true});
  after?.()
 }
 tick4(t0)
}
let inhibit=0;
function edgeStart(e){
 if(busy||drag4||!e.isPrimary||e.button!==0||e.target.closest('input,.bar4'))return;
 const lip=e.currentTarget,opening=lip!==pane;if(opening)lip.setPointerCapture(e.pointerId);
 const name=opening?(lip===north?'news':'control'):panel;
 drag4={id:e.pointerId,name,opening,x:e.clientX,y:e.clientY,h:display.clientHeight,t:performance.now(),el:lip,card:e.target.closest('.news4'),mode:''}
}
function edgeMove(e){
 const d=drag4;if(!d||e.pointerId!==d.id)return;
 const dy=(e.clientY-d.y)*(d.name==='news'?1:-1),dx=e.clientX-d.x;
 if(!d.mode){
  if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;
  if(d.card&&Math.abs(dx)>Math.abs(dy))d.mode='remove';
  else if(d.opening&&!mount4(d.name)){drag4=null;return}
  else d.mode='slide';
  d.el.setPointerCapture(e.pointerId);cancelPress()
 }
 if(d.mode==='remove'){d.card.style.transform='translate3d('+dx+'px,0,0)';d.card.style.opacity=1-Math.min(.8,Math.abs(dx)/d.card.clientWidth)}
 else draw4((d.opening?0:1)+dy/d.h)
}
function edgeFinish(e){
 const d=drag4;if(!d||d.id!==e.pointerId||e.type==='lostpointercapture'&&e.target!==d.el)return;drag4=null;
 if(!d.mode)return;
 inhibit=performance.now()+240;
 if(d.mode==='remove'){
  const dx=e.clientX-d.x,remove=e.type==='pointerup'&&Math.abs(dx)>d.card.clientWidth*.25;
  if(remove)dismissed.add(d.card.dataset.pad);
  const target=remove?'translateX('+Math.sign(dx)*112+'%)':'none';
  const finish=()=>{if(remove)d.card.remove();else d.card.style.cssText=''};
  if(reduced.matches)finish();else d.card.animate([{transform:d.card.style.transform,opacity:d.card.style.opacity},{transform:target,opacity:remove?0:1}],{duration:170,fill:'forwards',easing:'ease-out'}).finished.then(finish,finish);
  return
 }
 const dist=d.opening?progress:1-progress;
 const commit=e.type==='pointerup'&&(dist>.27||dist>.065&&performance.now()-d.t<360);
 settle4(d.opening===commit)
}
for(const edge of [north,south,pane]){
 edge.addEventListener('pointerdown',edgeStart);edge.addEventListener('pointermove',edgeMove);
 for(const key of ['pointerup','pointercancel','lostpointercapture'])edge.addEventListener(key,edgeFinish)
}
function open4(which){if(!busy&&performance.now()>inhibit&&mount4(which))settle4(true)}
let northTimer;
north.onclick=e=>{
 clearTimeout(northTimer);
 if(!pressOn()||!e.detail||!['home','lock'].includes(S.route))return open4('news');
 const page=S.route;
 northTimer=setTimeout(()=>{if(!root.classList.contains('rage4')&&S.route===page)open4('news')},385)
};south.onclick=()=>open4('control');
pane.addEventListener('input',e=>{
 const i=e.target,n=Number(i.value);if(!i.dataset.level)return;
 i.parentNode.style.setProperty('--level',100*n/i.max+'%');
 if(i.dataset.level==='sun'){pref.set('bright4',n);syncRadio()}
 else{S.volume=n;root.dataset.volume=n;pref.set('volume',n)}syncLevels()
});
pane.addEventListener('change',e=>{if(e.target.dataset.level==='volume')sound()});
function visit4(id){
 if(id==='pick'){surprise();return}
 if(S.route===id)return;
 if(inventory[id])detail=0;
 transition(id,'instant')
}
pane.addEventListener('click',e=>{
 const b=e.target.closest('[data-pad]');if(!b||busy||performance.now()<inhibit)return;
 const key=b.dataset.pad;
 if(['prevCut','nextCut','playCut'].includes(key)){
  feedback.haptic('tap');
  if(key!=='playCut')stepTrack(key==='prevCut'?-1:1,!speaker.paused);

  else toggleSong();
  refreshPad();return
 }
 if(key in opts){
  opts[key]=!opts[key];
  if(key==='plane'){opts.wifi=!opts.plane;opts.bt=false}
  for(const k in opts)pref.set('radio4-'+k,opts[k]);syncRadio();feedback.haptic('tap');sound();
  
 }else if(key==='clear'){notices.forEach(n=>dismissed.add(n[0]));pane.querySelector('.notes4').replaceChildren();sound()}
 else if(key==='camera')flash4();
 else if(key==='hide')settle4(false);
 else if(key==='pick')settle4(false,false,()=>visit4(key));
 else{visit4(key);settle4(false,false,()=>{})}
});
document.addEventListener('keydown',e=>{
 if(!panel)return;
 if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();settle4(false)}
 if(e.key==='Tab'){const all=[...pane.querySelectorAll('button,input')].filter(n=>n.getClientRects().length),idx=all.indexOf(document.activeElement);e.preventDefault();all[(idx+(e.shiftKey?-1:1)+all.length)%all.length]?.focus()}
},true);
window.addEventListener('blur',()=>{if(drag4){drag4=null;if(panel)settle4(false,true)}});
const bag=[stickers.wave,stickers.high,stickers.piano,stickers.puppet,...lucio.stickers];
let pool=[];
function surprise(src){
 if(S.asleep||S.off||performance.now()<eggTime)return;
 if(reduced.matches){if(!panel)notify('HighSwag • Stay High, Stay Swag!');return}
 eggTime=performance.now()+650;
 if(!src){if(!pool.length)pool=bag.slice();src=pool.splice(Math.floor(Math.random()*pool.length),1)[0]}
 const img=new Image();img.className='pop4';img.alt='';img.src=src;float.replaceChildren(img);
 const a=img.animate([{transform:'translateY(38%) scale(.36)',opacity:0},{transform:'translateY(-3%) scale(1.055)',opacity:1,offset:.12},{transform:'none',opacity:1,offset:.22},{transform:'none',opacity:1,offset:.85},{transform:'translateY(26%) scale(.75)',opacity:0}],{duration:2350,easing:'ease-out'});
 a.finished.then(()=>img.remove(),()=>img.remove())
}
function flash4(){
 if(!sculpt.hasCamera()){if(!S.off&&!S.asleep)notify('Зажми гнездо, чтобы вернуть камеру');return}
 const t=performance.now();if(t-flashTime<2500||S.off||S.asleep)return;flashTime=t;
 feedback.haptic('hardware');sound('wake');
 if(reduced.matches){notify('Камера • Щёлк!');return}
 const r=lens.getBoundingClientRect(),page=currentView;
 burst.style.setProperty('--ox',r.left+r.width*.5+'px');burst.style.setProperty('--oy',r.top+r.height*.5+'px');
 burst.animate([{opacity:0},{opacity:1,offset:.08},{opacity:.97,offset:.19},{opacity:.25,offset:.55},{opacity:0}],{duration:1130,delay:58,easing:'linear'});
 const ray=document.createElement('i');ray.className='ray4';lens.append(ray);
 ray.animate([{transform:'scale(.15)'},{transform:'scale(7)',offset:.28},{transform:'scale(20)'}],{duration:300,easing:'ease-in'}).finished.then(()=>ray.remove(),()=>ray.remove());
 lens.animate([{opacity:0},{opacity:1,offset:.12},{opacity:0}],{duration:670});
 
}
lens.onclick=e=>{if(!pressOn()||e.detail===0)flash4()};
let triple=[];
root.addEventListener('click',e=>{
 if(e.target.closest('.shutter4'))flash4();
 if(!panel&&S.route==='home'&&!homeEdit&&e.target.closest('.home-pages')&&!e.target.closest('button,a')){
 const t=performance.now();triple=triple.filter(n=>t-n<1150);triple.push(t);if(triple.length>=3){triple=[];surprise()}
 }
});


// Decode the first shopping and launch surfaces in idle time.
const warm=()=>{for(const key of ['assets/18e533cf615e.webp','assets/277ee24a71a5.webp',...cuts,'assets/a1077cac6db6.webp','assets/3294a7995a1e.jpg']){const img=new Image();img.src=key;img.decode?.().catch(()=>{})}};
root.addEventListener('pointerdown',()=>{if(!navigator.connection?.saveData)(window.requestIdleCallback||window.setTimeout)(warm)},{once:true,passive:true});
// Local story reel. No social login or external tracking.
// An elastic indentation follows the contact. Read the texture once, only shade moving caps.
function capPress(group,buttons){
 const texture=new Image(),N=144;
 const parts=buttons.map((button,i)=>{
  let cap=document.createElement('canvas');cap.width=N;cap.height=N;button.append(cap);
  return {cap,c:cap.getContext('2d',{willReadFrequently:true}),a:0,v:0,x:72,y:72}
 });
 let target=-1,frame=0,last=0;
 function step(t){
  frame=0;if(!group.isConnected)return;
  const dt=last?Math.min(.033,(t-last)*.001):.016;last=t;let live=false;
  parts.forEach((s,i)=>{
   let aim=target===i?1:0;
   if(!s.raw||s.a===aim&&s.v===0)return;
   for(let j=0;j<4;j++){s.v+=(370*(aim-s.a)-29*s.v)*dt/4;s.a+=s.v*dt/4}
   if(Math.abs(s.v)+Math.abs(aim-s.a)<.015||reduced.matches){s.v=0;s.a=aim}else live=true;
   const a=s.a,src=s.raw.data,out=s.tmp.data;
   if(!a){s.c.putImageData(s.raw,0,0);return}
   for(let y=0,k=0;y<N;y++){
    let dy=y-s.y;
    for(let x=0;x<N;x++,k+=4){
     const dx=x-s.x,d=(dx*dx+dy*dy)/1760,w=a/((1+d)*(1+d)),mult=1+.31*w;
     let u=Math.floor(s.x+dx*mult+.5),v=Math.floor(s.y+dy*mult-w*7+.5);
     if(u<0||u>=N||v<0||v>=N){out[k+3]=0;continue}
     const pos=4*(u+v*N),lum=1+w*((dy+dx*.45)*.017-.14);
     out[k]=src[pos]*lum;out[k+1]=src[pos+1]*lum;out[k+2]=src[pos+2]*lum;out[k+3]=src[pos+3];
    }
   }s.c.putImageData(s.tmp,0,0)
  });
  if(live)frame=requestAnimationFrame(step);else last=0;
 }
 function start(){if(!frame)frame=requestAnimationFrame(step)}
 texture.onload=()=>{
  if(!group.isConnected)return;
  parts.forEach((s,i)=>{
   s.c.drawImage(texture,texture.width*([12,448,875,1297,1730][i]/2172),texture.height*.201,texture.width*429/2172,texture.height*.603,0,0,N,N);
   s.raw=s.c.getImageData(0,0,N,N);s.tmp=s.c.createImageData(N,N);s.cap.parentElement.classList.add('molded')
  });start()
 };texture.src='assets/18e533cf615e.webp';
 return (i,e)=>{
  target=i;
  if(e&&parts[i]){let r=buttons[i].getBoundingClientRect(),s=parts[i];s.x=Math.min(99,Math.max(45,N*(e.clientX-r.left)/r.width));s.y=Math.min(99,Math.max(45,N*(e.clientY-r.top)/r.height));if(s.a===1)s.a=.999}
  start()
 }
}

function concert(){
 return `<div class="pianoLive" role="img" aria-label="HighSwag прыгает по клавишам"><i></i><i></i><i></i><canvas width="736" height="736"></canvas></div>`
}
function playLive(area){
 const canvas=area.querySelector('.pianoLive canvas');if(!canvas||canvas.dataset.busy)return;canvas.dataset.busy='1';warmGuide();
 const g=canvas.getContext('2d');if(!g)return;
 const mic=new Image();mic.src='assets/85166f04cfa9.webp';
 const steps=[2,3,4,3,2,1,2,1],w=736/6;
 let elapsed=0,stamp=0;
 function paint(t){
  if(!canvas.isConnected)return;
  const dt=stamp?Math.min(50,t-stamp):0;stamp=t;
  if(![waveArt,keysArt,beanie,mic].every(v=>v.naturalHeight)){
    if([waveArt,keysArt,beanie,mic].some(v=>v.complete&&!v.naturalHeight))return;
    return requestAnimationFrame(paint)
  }
  if(!canvas.closest('.igPaused,.igHold,[inert]')&&!document.hidden&&!panel&&!reduced.matches)elapsed+=dt;
  const beat=elapsed/575,idx=Math.floor(beat)%8,phase=beat%1,from=steps[idx],to=steps[(idx+1)%8],u=Math.min(1,Math.max(0,(phase-.14)/.79)),air=4*u*(1-u),x=(from+.5+(to-from)*u)*w;
  const impact=Math.exp(-((phase-.066)**2)/.0038)+.53*Math.exp(-((phase-.99)**2)/.0019);
  g.clearRect(0,0,736,736);g.fillStyle='#100c1e';g.fillRect(0,534,736,202);
  for(let i=0;i<6;i++){
   let force=(i===from?impact:i===to&&phase>.9?impact:0);
   g.save();g.translate(i*w,537+force*19);g.beginPath();g.roundRect(1,0,w-2,193,10);g.clip();
   g.drawImage(keysArt,31+103*(i%4),63,103,170,0,0,w,165);
   g.drawImage(keysArt,35+103*(i%4),409,93,26,0,164,w,29);
   g.restore();
  }
  for(let i=0;i<2;i++)g.drawImage(keysArt,30,18,415,48,368*i,511,369,43);
  g.save();g.fillStyle='#100b11a0';g.beginPath();g.ellipse(x-22,658+17*impact,112-air*47,16-air*5,0,0,Math.PI*2);g.fill();g.restore();
  g.save();g.translate(x,660+17*impact-139*air);g.rotate(.092*(to-from)*Math.sin(2*Math.PI*u)+.033*Math.sin(beat*Math.PI));g.scale(1+impact*.076,1-impact*.094);
  g.drawImage(waveArt,-133,-419,228,425);
  g.save();g.translate(-9,-359);g.rotate(-.08+.032*Math.sin(beat*Math.PI));g.drawImage(beanie,-77,-136,154,148);g.restore();
  g.translate(29,-311);g.rotate(-.61+.083*air);g.beginPath();g.roundRect(-20,-23,42,86,17);g.clip();g.drawImage(mic,-42,-23,86,86);g.restore();
  if(!reduced.matches)requestAnimationFrame(paint)
 }
 requestAnimationFrame(paint)
}
function rapScene(){
 return `<article class="igScene rapFun"><h2>Русский рэп</h2><div class="ground"></div><div class="dropMic"><img src="assets/85166f04cfa9.webp" alt="Микрофон падает на сцену"></div><div class="soul"><em>× ×</em><b></b></div><div class="flatline"><svg viewBox="0 0 220 34"><path stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round" d="M4 20h20l5-9 7 19 6-26 7 16h22l5-4 5 7 5-6 7 3h122"/></svg></div><button class="clink" data-ig="rap">Реанимировать</button></article>`
}

const channels=['Компьютеры','LAN','MIDAS','Пианино','RAP','Красная пл.','MASQUE','Альбом'];
const pics=[D.photos[0].url,D.photos[1].url,'assets/277ee24a71a5.webp',D.photos[2].url,'assets/85166f04cfa9.webp',D.photos[3].url,'assets/277ee24a71a5.webp','assets/0b183732d2cc.jpg'];
const reelState={page:0,likes:new Set()};
const storySVG={
 heart:'<path d="M12 21C9 18 2 14 2 8.3 2 2.4 9 1.5 12 6c3-4.5 10-3.6 10 2.3C22 14 15 18 12 21Z"/>',
 pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
 play:'<path d="M6 4l13 8-13 8Z" fill="currentColor"/>',
 close:'<path d="M5 5l14 14m0-14L5 19"/>',
 link:'<path d="M10 6l2-2a5.6 5.6 0 0 1 8 8l-3 3m-3 3-2 2a5.6 5.6 0 0 1-8-8l3-3m1 7 8-8"/>',
 back:'<path d="M15 5l-7 7 7 7"/>',next:'<path d="M9 5l7 7-7 7"/>'
};
const isvg=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${storySVG[k]}</svg>`;
function sceneMarkup(i){
 if(i===4)return rapScene();
 if(i===3)return `<article class="igScene withFrame"><div class="storyShot">${concert()}</div><div class="iVignette"></div><button class="clink" data-visit="shows">Афиша</button></article>`;
 if(i>4)i--;
 const go=(k,label)=>`<button class="clink" data-visit="${k}">${isvg('link')}${label}</button>`;
 if(i===2||i===5){
 const key=i===2?'gold':'tee';
 return `<article class="igScene room"><div class="iVignette"></div><button class="rack" data-visit="${key}" aria-label="${inventory[key].title}"><span class="printFrame clayFit ${key==='tee'?'masks':''}"><img src="assets/277ee24a71a5.webp" alt=""></span></button>${go(key,inventory[key].title)}</article>`
 }
 if(i===6)return `<article class="igScene scene-0"><img draggable="false" class="iBack" src="${pics[i>=4?i+1:i]}" alt=""><div class="iVignette"></div><h2 class="albumLetters">TRANJIRIO<br><em>LUCIO</em></h2>${go('music','Слушать альбом')}</article>`;
 const a=[0,1,0,2,3][i];
 return `<article class="igScene withFrame"><div class="storyShot"><img draggable="false" src="${pics[i>=4?i+1:i]}" alt="${D.photos[a].name}">${atmosphere(a)}</div><div class="iVignette"></div>${i===0?go('tee','MASQUE'):i===1?go('photos','Фотоплёнка'):i===3?go('shows','Афиша'):go('gold','MIDAS')}</article>`
}
function classicIg(){
 const i=reelState.page;
 return status(true)+`<section class="igReel" tabindex="0" aria-label="Истории HighSwag">
 <div class="igTrack">${sceneMarkup(i)}</div>
 <div class="igSteps">${channels.map((c,n)=>`<span><i style="transform:scaleX(${n<i?1:0})"></i></span>`).join('')}</div>
 <div class="igBy"><span class="igFace"></span><strong>highswxg</strong><small>${channels[i]}</small>
 <button data-ig="pause" aria-label="Пауза">${isvg('pause')}</button><button data-ig="exit" aria-label="Закрыть истории">${isvg('close')}</button></div>
 <div class="igBar"><button data-ig="back" aria-label="Предыдущая история">${isvg('back')}</button>
 <div class="iReactions">${[stickers.high,stickers.wave,stickers.piano].map((src,n)=>`<button aria-label="${['Сто','Дай пять','Клавиши'][n]}" data-ig="${n}"><img alt="" src="${src}"></button>`).join('')}</div>
 <button data-ig="like" aria-label="Нравится" aria-pressed="false">${isvg('heart')}</button>
 <button data-ig="next" aria-label="Следующая история">${isvg('next')}</button></div></section>`
}
function bindReel(view){
 const q=x=>view.querySelector(x),roll=q('.igReel'),track=q('.igTrack'),like=q('[data-ig=like]'),pause=q('[data-ig=pause]'),steps=[...view.querySelectorAll('.igSteps i')];
 let index=reelState.page,paused=reduced.matches,frame=0,last=0,elapsed=0,held=null,stopped=false,ignore=0;
 const setPaused=on=>{paused=on;roll.classList.toggle("igPaused",on);pause.innerHTML=isvg(on?'play':'pause');pause.setAttribute('aria-label',on?'Продолжить':'Пауза')};
 const update=()=>{
   playLive(track);q('.igBy small').textContent=channels[index];like.setAttribute('aria-pressed',String(reelState.likes.has(index)));
   steps.forEach((s,i)=>s.style.transform='scaleX('+(i<index?1:0)+')');
   if(!navigator.connection?.saveData&&pics[index+1]){const n=new Image();n.src=pics[index+1]}
 };
 function show(n){
  if(n>=channels.length){reelState.page=0;view._end();return}
  const before=index;index=reelState.page=Math.max(0,n);elapsed=0;
  track.innerHTML=sceneMarkup(index);update();
  if(!reduced.matches)track.firstElementChild.animate([{transform:'scale(1.055) translateX('+(n>before?2:-2)+'%)'},{transform:'none'}],{duration:270,easing:'ease-out'})
 }
 function run(now){
  if(stopped||!view.isConnected)return;
  const dt=last?Math.min(70,now-last):0;last=now;
  if(!paused&&!held&&!document.hidden&&!panel&&!stage.inert&&!view.inert&&overlay.hidden&&currentView?.contains(view)){
   const image=track.querySelector('img');
   if(!image||image.complete)elapsed+=dt;
   const pct=Math.min(1,elapsed/(index===1?11000:8500));
   steps[index].style.transform='scaleX('+pct+')';
   if(pct>=1)show(index+1);
  }
  if(!stopped)frame=requestAnimationFrame(run)
 }
 const react=(src)=>{
  const mark=document.createElement('span');mark.className='igFloat';mark.innerHTML=src?`<img src="${src}" alt="">`:isvg('heart');
  q('.igFloat')?.remove();roll.append(mark);
  if(reduced.matches){setTimeout(()=>mark.remove(),620);return}
  mark.animate([{transform:'scale(.4)',opacity:0},{transform:'rotate(-10deg) scale(1.1)',opacity:1,offset:.21},{transform:'rotate(6deg) scale(.93)',opacity:1,offset:.68},{transform:'translateY(-28%) scale(1.2)',opacity:0}],{duration:1460,easing:'ease-out'}).finished.then(()=>mark.remove(),()=>mark.remove())
 };
 function action(key){
  feedback.haptic('tap');
  if(key==='rap'){show(index);sound('press');setPaused(false);return}if(key==='pause')setPaused(!paused);
  else if(key==='exit')view._end();
  else if(key==='like'){
   if(reelState.likes.has(index))reelState.likes.delete(index);else{reelState.likes.add(index);react()}
   like.setAttribute('aria-pressed',String(reelState.likes.has(index)))
  }else if(key==='next'||key==='back')show(index+(key==='next'?1:-1));
  else react([stickers.high,stickers.wave,stickers.piano][Number(key)])
 }
 roll.addEventListener('click',e=>{
  if(stopped||e.detail&&performance.now()<ignore)return;
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.visit){if(inventory[b.dataset.visit])detail=0;transition(b.dataset.visit,'push')}
  else if(b.dataset.ig)action(b.dataset.ig)
 });
 roll.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||view.inert)return;
  roll.classList.add('igHold');held={id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now(),control:e.target.closest('button')};
  if(!held.control)roll.setPointerCapture(e.pointerId)
 });
 function lift(e){
  if(e.pointerId!==held?.id)return;
  const d=held;held=null;roll.classList.remove('igHold');
  if(e.type!=='pointerup')return;
  const dx=e.clientX-d.x,dy=e.clientY-d.y;
  if(Math.abs(dy)>44&&Math.abs(dy)>Math.abs(dx)){ignore=performance.now()+240;if(dy>0)view._end();else show(index+1);return}
  if(Math.abs(dx)>33){ignore=performance.now()+240;show(index+(dx<0?1:-1));return}
  if(performance.now()-d.t>230){ignore=performance.now()+240;return}
  if(!d.control){const r=roll.getBoundingClientRect();show(index+(d.x-r.left<r.width*.4?-1:1))}
 }
 roll.addEventListener('pointerup',lift);roll.addEventListener('pointercancel',lift);
 roll.addEventListener('lostpointercapture',lift);
 roll.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();action(e.key==='ArrowRight'?'next':'back')}else if(e.key===' '&&!e.target.closest('button')){e.preventDefault();action('pause')}});
 view._stopFX=()=>{stopped=true;cancelAnimationFrame(frame)};
 view._abortGesture=()=>{held=null;roll.classList.remove('igHold')};setPaused(paused);update();frame=requestAnimationFrame(run)
}

// Match the existing case contours. Hit targets stay stationary while the clay moves.
// Case electronics. All geometry is in chassis coordinates, 400 × 774.
function sculptCase(){
 const skin=root.querySelector('.caseSkin'),bed=document.createElement('div'),image=new Image(),board=new Image();
 bed.className='kneadBed';bed.setAttribute('aria-hidden','true');root.querySelector('.pressBed').after(bed);
 const W=400,H=774,D=devicePixelRatio>1.3?2:1.5,N=Math.round(W*D),M=Math.round(H*D);
 const pi=Math.PI,tau=2*pi,{sin,cos,abs,min,max,sqrt}=Math;
 const clamp=(n,lo=0,hi=1)=>max(lo,min(hi,n));
 const canvas=(w,h)=>{const a=document.createElement('canvas');a.width=w;a.height=h;return a};
 const sheet=canvas(N,M),ink=sheet.getContext('2d');
 sheet.className='sculptSheet';bed.append(sheet);
 const coat=getComputedStyle(skin).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/);
 if(coat)image.src=coat[1];
 const dents=[],fingers=new Set(),loose=[],lost=new Set();
 let sample,held,repair,hinted=false,plate,pc,frame=0,last=0,fall,pen,loaded=false;
 // A shared board runs under both bezels. Texture rectangles refer to the unscaled atlas.
 const parts=[
  {id:'camera',x:141.4,y:85.7,w:47,h:49,r:7,t:11,uv:[166,433,337,363],pops:10,lens:true},
  {id:'receiver',x:205,y:87,w:68,h:20,r:10,t:7,uv:[579,518,460,132],pops:12},
  {id:'A5',x:306,y:85,w:66,h:66,r:6,t:8,uv:[821,61,300,294],pops:12},
  {id:'cell',x:89,y:696,w:96,h:72,r:10,t:15,uv:[11,861,496,380],pops:12},
  {id:'motor',x:321,y:693,w:61,h:61,r:30.5,t:10,uv:[1017,817,223,227],pops:12}
 ];
 const smd={id:'smd',uv:[260,36,105,90],w:13,h:11,t:5,r:2};
 const screw={id:'screw',uv:[6,6,109,108],w:10,h:10,t:6,r:5};
 const blue={id:'blue',uv:[1184,163,61,106],w:7,h:13,t:5,r:2};
 function rr(g,x,y,w,h,r){
  g.beginPath();r=min(r,w*.5,h*.5);
  g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);
  g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()
 }
 function paintSprite(g,uv,x,y,w,h){
  if(loaded){const ratio=board.naturalWidth/1254;
   g.drawImage(board,uv[0]*ratio,uv[1]*ratio,uv[2]*ratio,uv[3]*ratio,x,y,w,h)}
  else {g.fillStyle='#192e2a';g.fillRect(x,y,w,h)}
 }
 function dome(g,x,y,r,colors){
  const grad=g.createRadialGradient(x-.32*r,y-.45*r,.02*r,x,y,r);
  colors.forEach((v,i)=>grad.addColorStop(i/(colors.length-1),v));
  g.fillStyle=grad;g.beginPath();g.arc(x,y,r,0,tau);g.fill()
 }
 function socket(g,p,reverse=false){
  const w=p.w,h=p.h;
  g.save();rr(g,-w/2,-h/2,w,h,p.r);g.clip();
  const grad=g.createLinearGradient(0,-h/2,0,h/2);
  grad.addColorStop(0,'#0d1010');grad.addColorStop(.8,reverse?'#365f51':'#173e37');grad.addColorStop(1,'#0c1917');
  g.fillStyle=grad;g.fillRect(-w/2,-h/2,w,h);
  const nx=p.lens?7:max(3,Math.floor(w/6.5)),ny=p.lens?7:max(2,Math.floor(h/6.5));
  for(let i=0;i<ny;i++)for(let j=0;j<nx;j++){
   const x=(j-(nx-1)/2)*w/(nx+1),y=(i-(ny-1)/2)*h/(ny+1);
   if(p.lens&&abs(x)<11&&abs(y)<11||p.id==='cell'&&j>1&&j<nx-2||reverse&&i>1&&i<ny-2)continue;
   dome(g,x,y,min(w/(nx+1),h/(ny+1))*.37,['#fff3c4','#efb341','#b57227','#442e18'])
  }
  if(p.lens){
   rr(g,-10.5,-10.5,21,21,3);g.fillStyle='#afa699';g.fill();
   rr(g,-9,-9,18,18,2);g.fillStyle='#100e12';g.fill();
   const a=g.createLinearGradient(-7,-8,6,8);a.addColorStop(0,'#7959d8');a.addColorStop(.39,'#252752');a.addColorStop(.75,'#1b778f');a.addColorStop(1,'#5d6092');
   g.fillStyle=a;g.fillRect(-7,-7,14,14)
  }else if(p.id==='cell'){
   paintSprite(g,[584,10,170,325],-w*.31,-h*.5,w*.38,h);
   paintSprite(g,[0,130,460,162],-w*.4,-h*.13,w*.91,h*.25)
  }
  g.restore()
 }
 function partsArt(p){
  if(!loaded||p.front||p.dirt)return;
  for(const name of ['front','back']){
   const w=Math.ceil(p.w*4),h=Math.ceil(p.h*4),texture=p[name]=canvas(w,h),g=texture.getContext('2d');
   g.scale(w/p.w,h/p.h);g.translate(p.w/2,p.h/2);
   if(name==='back')socket(g,p,true);
   else{rr(g,-p.w/2,-p.h/2,p.w,p.h,p.r);g.clip();paintSprite(g,p.uv,-p.w/2,-p.h/2,p.w,p.h)}
  }
 }
 function boardLayer(){
  if(!plate){plate=canvas(N,M);pc=plate.getContext('2d',{willReadFrequently:true})}
  const g=pc;
  g.setTransform(D,0,0,D,0,0);g.fillStyle='#0a1a1b';g.fillRect(0,0,W,H);
  if(!loaded)return;
  for(let y=126;y<640;y+=130){
   paintSprite(g,[6,3,762,405],15,y,244,131);
   paintSprite(g,[540,419,341,390],258,y,126,131)
  }
  for(const x of [18,337]){
   for(let y=116;y<660;y+=106)paintSprite(g,[0,423,164,407],x,y,45,106)
  }
  // Carrier board with a continuous copper flex at left and the chip bay on the right.
  paintSprite(g,[0,2,815,416],18,27,246,117);
  paintSprite(g,[739,2,515,416],253,27,129,117);
  paintSprite(g,[668,842,339,194],14,628,212,125);
  paintSprite(g,[630,845,413,401],213,630,173,118);
  paintSprite(g,[490,870,186,338],133,659,39,73);
  paintSprite(g,[939,817,314,271],269,662,86,75);
  // A socket is permanently present BELOW every component, including the moving ones.
  for(const p of parts){
   g.save();g.translate(p.x,p.y);partsArt(p);
   rr(g,-p.w*.5-2,-p.h*.5-2,p.w+4,p.h+4,p.r+1.9);g.fillStyle='#080b0f';g.fill();
   socket(g,p);
   if(!lost.has(p.id)&&p.front){
    g.shadowColor='#030108dc';g.shadowOffsetX=1.45*D;g.shadowOffsetY=2.2*D;g.shadowBlur=2.3*D;
    g.drawImage(p.front,-p.w/2,-p.h/2,p.w,p.h)
   }
   g.restore()
  }
 }
 function fullDraw(){
  if(!dents.length&&!glass.length)return;
  boardLayer();for(const d of dents)repaint(d);queueDraw(true)
 }
 board.onload=()=>{loaded=true;fullDraw()};
 function load(){if(!board.src)board.src='clay-board.8707aed83191.webp'}
 function skinTexture(){
  if(sample!==undefined||!image.naturalWidth)return;
  try{
   const c=canvas(N,M),g=c.getContext('2d',{willReadFrequently:true});
   g.drawImage(image,-.007*N,-.041*M,N*1.014,M*1.112);
   sample=g.getImageData(0,0,N,M).data;c.width=c.height=1;
  }catch{sample=null}
 }
 image.onload=()=>{if(dents.length){skinTexture();for(const d of dents)repaint(d)}};
 const dist=(a,x,y)=>Math.hypot(a.x-x,a.y-y);
 function partAt(x,y){
  let pick,near=1;
  for(const p of parts){
   const f=((p.x-x)/(p.w/2+13))**2+((p.y-y)/(p.h/2+14))**2;
   if(f<near){near=f;pick=p}
  }
  return pick
 }


 // Each dent has a persistent, irregular distance profile. Neighbouring
 // tears share a depth field, so there is no seam or duplicate electronics.
 const LIMIT=88;
 function makeDent(x,y,part){
  const centerX=Math.round(x*D),centerY=Math.round(y*D);
  const x0=max(0,centerX-Math.ceil(LIMIT*D)),x1=min(N,centerX+Math.ceil(LIMIT*D));
  const y0=max(0,centerY-Math.ceil(LIMIT*D)),y1=min(M,centerY+Math.ceil(LIMIT*D));
  const w=x1-x0,h=y1-y0,phase=Math.random()*tau;
  const radius=new Float32Array(w*h),clay=new Float32Array(w*h);
  for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
   const px=(i+x0)/D-x,py=(j+y0)/D-y;
   const qx=px/(part?.id==='cell'?1.22:1.04),qy=py*1.075;
   const r0=sqrt(qx*qx+qy*qy),t=Math.atan2(qy,qx),rough=sin(5*t+phase)*.047+cos(3*t-phase)*.046+sin(9*t+phase)*.026+sin(17*t-phase)*.019+cos(32*t-phase)*.009;
   radius[k]=r0;
   clay[k]=r0*(1+rough)+.35*sin(.54*px+.84*py)+.19*cos(2*px-py)
  }
  return {x,y,x0,y0,x1,y1,w,h,part,radius,clay,phase,level:0,times:0}
 }
 function repaint(d){
  skinTexture();
  const {w,h,x0,y0}=d,L=w*h;
  const height=new Float32Array(L),cut=new Float32Array(L),out=ink.createImageData(w,h),pixels=out.data;
  cut.fill(-60);
  let broken=false;
  for(const a of dents){
   const u=a.level,deep=clamp((u-5)/5);
   const cx0=max(a.x0,x0),cx1=min(a.x1,d.x1),cy0=max(a.y0,y0),cy1=min(a.y1,d.y1);
   if(u<=0||cx1<=cx0||cy1<=cy0)continue;
   const rad=20+sqrt(min(u,6))*10.6,amplitude=1.6+u*1.65;
   const opened=deep>0?(7+deep*(a.part?.id==='receiver'?35:a.part?.lens?38:46)):0;
   const harm=clamp(u/6);
   for(let j=cy0;j<cy1;j++){
    let k=(j-y0)*w+cx0-x0,ix=(j-a.y0)*a.w+cx0-a.x0;
    for(let i=cx0;i<cx1;i++,ix++,k++){
     const r=a.radius[ix]+harm*(a.clay[ix]-a.radius[ix]),s=r/rad;
     if(s<1.38){
      const rel=max(0,1-s*s),gap=(s-.92)*5.5;
      const fine=(s<.86?.12*sin(a.radius[ix]*2.7+.3*sin(i*.27))*(1-s):0);
      const z=amplitude*(.23*max(0,1-gap*gap)**2-rel*rel)+fine;
      if(abs(z)>abs(height[k]))height[k]=z
     }
     if(opened){
      const e=opened-r;
      const diff=max(0,5.5-abs(cut[k]-e));
      cut[k]=max(cut[k],e)+diff*diff/22;
      broken=true
     }
    }
   }
  }
  let under;
  if(broken){
   if(!plate)boardLayer();
   under=pc.getImageData(x0,y0,w,h).data;
   for(let i=0;i<L;i++){
    const edge=cut[i];
    if(edge<-18)continue;
    const lip=clamp(1-abs(edge+5.9)/9);
    const rim=lip*lip*(3-2*lip);
    height[i]=height[i]*clamp((-edge-6)/12)+rim*4.8-8.6*clamp((edge+3.4)/6.7);
   }
  }
  for(let j=1;j<h-1;j++){
   const py=(j+y0)/D;
   for(let i=1;i<w-1;i++){
    const k=j*w+i,edge=cut[k],z=height[k];
    if(abs(z)<.001&&edge<-15)continue;
    const px=(i+x0)/D;
    // Keep the metal rails, display and independently sprung Home assembly intact.
    const rx=max(0,abs(px-200)-141),ry=max(0,abs(py-389)-318);
    const bound=32-sqrt(rx*rx+ry*ry);
    const home=sqrt((px-200)**2+(py-698)**2)-43;
    const border=clamp(min(bound,home)*.55);
    if(!border||px>38&&px<362&&py>144&&py<628)continue;
    const qi=k*4;
    if(edge>0){
     const shade=.27+.73*clamp(edge/7)**.7;
     pixels[qi]=under[qi]*shade;pixels[qi+1]=under[qi+1]*shade;pixels[qi+2]=under[qi+2]*shade;
     pixels[qi+3]=255*border;continue
    }
    const dx=(height[k+1]-height[k-1])*D*.5,dy=(height[k+w]-height[k-w])*D*.5;
    const norm=1/sqrt(1+dx*dx+dy*dy);
    const diffuse=(.44*dx+.64*dy+.67)*norm,spec=max(0,(.234*dx+.38*dy+.893)*norm);
    const fade=clamp(abs(z)*2.5+abs(dx)*1.8+abs(dy)*1.8+clamp((edge+10)/9));
    const q=(clamp(Math.round(y0+j+dy*3),0,M-1)*N+clamp(Math.round(x0+i+dx*3),0,N-1))*4;
    const grain=(((i*38159+j*19271+i*j*223)^((j*137)^i))&255)/255-.5;
    const ao=clamp((edge+5)*.24);
    const light=clamp(.85+.75*(diffuse-.63)+min(z,0)*.039,.18,1.42);
    const shine=65*spec**16+grain*(edge>-12?14:7)+max(0,z)*2;
    for(let b=0;b<3;b++){
     const color=sample?sample[q+b]:[40,39,42][b];
     pixels[qi+b]=max(5,(min(color,edge>-15?72:120)*light+shine)*(1-ao*.71))
    }
    pixels[qi+3]=255*fade*border
   }
  }
  ink.putImageData(out,x0,y0);if(tension||torn)queueDraw();
  sheet.dataset.depth=String(dents.reduce((n,a)=>max(n,a.times),0));
  sheet.dataset.holes=String(dents.filter(a=>a.times>=6).length);
  sheet.dataset.detached=Array.from(lost).join(' ');
 }


 // A flex connector rides the moving body, draws taut and snaps back.
 function flex(g,b){
  const cell=b.p.id==='cell';
  if(!cell&&!b.p.lens||b.age>.595)return;
  const clip=cell?.315:.382;
  const f=clamp((b.age-clip)/.186),back=1-f*f*(3-2*f);
  const x=b.p.x+(cell?47:-21),y=b.p.y+(cell?-3:1);
  const angle=b.az,offset=(cell?41:-17)*545/(545-min(b.z,336));
  const u=x+back*(b.x+offset*cos(angle)-x),v=y+back*(b.y+offset*sin(angle)-y);
  const slack=(15+10*sin(10*b.age)+25*sin(f*pi))*back;
  const q=(cell?1:-1)*slack;
  g.save();
  g.globalAlpha=clamp(back*4);
  g.lineCap='round';g.lineJoin='round';
  for(let i=0;i<(cell?2:1);i++){
   const off=i*6;
   const path=new Path2D();path.moveTo(x,y+off);
   path.bezierCurveTo(x+2*q,y+off,u+q*.5,v+slack*1.55+off,u,v+off);
   const widths=cell?[5.9,4.7,1.8]:[11.7,9,6.6,4.8,1.5];
   const colors=cell?(i?['#060407','#222026','#5b5656']:['#601211','#c42a29','#ff7367']):['#3e1a0c','#cb601e','#ffb54d','#c75712','#ffc163'];
   widths.forEach((w,k)=>{g.strokeStyle=colors[k];g.lineWidth=w;g.stroke(path);g.translate(-.17,-.22)})
  }
  g.restore()
 }


 // Lightweight rigid bodies. Each part has two textured faces, a rounded,
 // bevelled mesh, a thickness and its own angular velocity and restitution.
 function outline(w,h,r){
  const vertices=[];
  for(let corner=0;corner<4;corner++){
   const x=(corner===0||corner===3?1:-1)*(w/2-r),y=(corner<2?1:-1)*(h/2-r);
   for(let j=0;j<=6;j++){
    const a=pi*.5*(corner+j/6);
    vertices.push([x+r*cos(a),y+r*sin(a)])
   }
  }
  return vertices
 }
 function polygon(g,points){
  g.beginPath();for(const [x,y] of points)g.lineTo(x,y);g.closePath()
 }
 function sidewalls(g,path,offset,base){
  const [a,b]=offset;
  if(abs(a)+abs(b)<.04)return;
  g.lineJoin='round';g.lineWidth=.48;
  for(let i=0;i<path.length;i++){
   const [x,y]=path[i],[u,v]=path[(i+1)%path.length];
   if((v-y)*a-(u-x)*b<0)continue;
   const length=sqrt((v-y)**2+(u-x)**2)||.01;
   const sun=clamp(.49+.48*((x-u)*(-.72)+(v-y)*(-.61))/length);
   const c=Math.floor(base*(.36+.65*sun)+sin(i*3)*2);
   polygon(g,[[x,y],[u,v],[u+a,v+b],[x+a,y+b]]);
   g.strokeStyle=g.fillStyle='rgb('+c+','+Math.floor(c*.955)+','+Math.ceil(c*.97)+')';g.fill();g.stroke()
  }
 }
 function renderBody(g,b){
  const p=b.p,X=cos(b.ax),Y=sin(b.ax),A=cos(b.ay),B=sin(b.ay),C=cos(b.az),E=sin(b.az);
  const ux=C*A,uy=E*A,vx=C*B*Y-E*X,vy=E*B*Y+C*X,nx=C*B*X+E*Y,ny=E*B*X-C*Y,nz=A*X;
  const front=nz>=0,sign=front?1:-1;
  const scale=545/(545-min(336,b.z)),sx=nx*sign,sy=ny*sign;
  const sw=p.w*(.68+abs(A)*.32),sh=p.h*(.56+.44*abs(X));
  g.save();g.translate(b.x+min(19,b.z*.09),b.y+3+min(35,b.z*.18));
  g.scale(sw*(.72+b.z*.0015),sh*(.58+b.z*.0018));
  const shad=g.createRadialGradient(0,0,.19,0,0,1.04);
  shad.addColorStop(0,'rgba(2,0,14,'+(.61/(1+.012*b.z))+')');shad.addColorStop(1,'rgba(2,0,10,0)');
  g.fillStyle=shad;g.fillRect(-1.1,-1.1,2.2,2.2);g.restore();
  g.save();g.translate(b.x,b.y);g.scale(scale,scale);
  if(p.dirt){
   g.rotate(b.az);g.scale(1,.58+.36*abs(X));dome(g,0,0,p.w*.5,['#817a73','#4c4845','#1f1f22','#0d0c0e']);g.restore();return
  }
  const rings=p.ring||(p.ring=outline(p.w,p.h,p.r));
  function plane(h){return rings.map(([x,y])=>[ux*x+vx*y+sx*h,uy*x+vy*y+sy*h])}
  const thickness=p.t,cap=plane(thickness*.5);
  const silver=p.id==='screw'||p.id==='receiver'||p.id==='motor';
  const base=p.id==='glass'?87:p.fragment?90:silver?175:p.lens?66:58;
  sidewalls(g,cap,[-sx*thickness,-sy*thickness],base);
  if(thickness>=5){
   const seam=plane(.05*thickness);sidewalls(g,seam,[-sx*1.35,-sy*1.35],silver?65:15);
   sidewalls(g,cap,[-sx*1.1,-sy*1.1],silver?226:101);
  }
  if(abs(nz)>.016){
   g.save();g.transform(ux,uy,vx,vy,sx*thickness/2,sy*thickness/2);
   if(p.front)g.drawImage(front?p.front:p.back,-p.w/2,-p.h/2,p.w,p.h);
   else{g.fillStyle='#212127';rr(g,-p.w/2,-p.h/2,p.w,p.h,p.r);g.fill()}
   const light=(-.4*sx-.5*sy+.73*abs(nz));
   g.fillStyle=light>.9?'#fff5cf25':'rgba(8,5,20,'+clamp(.28-.38*light,0,.49)+')';
   if(p.fragment)polygon(g,p.ring);else rr(g,-p.w/2,-p.h/2,p.w,p.h,p.r);g.fill();g.restore()
  }
  if(front&&p.lens&&p.front){
   // A sapphire lens on a separate protruding barrel throws a moving glint.
   const barrel=p.barrel||(p.barrel=outline(31.3,31.3,15.65));
   const face=barrel.map(([x,y])=>[ux*x+vx*y+sx*(thickness/2+6),uy*x+vy*y+sy*(thickness/2+6)]);
   sidewalls(g,face,[-sx*6,-sy*6],53);
   if(nz>.025){
    g.save();g.transform(ux,uy,vx,vy,sx*(thickness/2+6),sy*(thickness/2+6));
    g.beginPath();g.arc(0,0,15.65,0,tau);g.clip();
    g.drawImage(p.front,-p.w/2,-p.h/2,p.w,p.h);
    g.strokeStyle='#a5a9c966';g.lineWidth=.65;g.stroke();
    g.globalAlpha=.38;dome(g,-3-3*nx,-3-4*ny,3,['#fff','#7bd4ff','#4488ff00']);g.restore()
   }
  }
  g.restore()
 }
 function locate(){
  if(!fall)return;
  const r=root.getBoundingClientRect(),s=r.width/W;
  fall.style.cssText='position:fixed;pointer-events:none;z-index:2147483645;left:'+(r.left-96*s)+'px;top:'+(r.top-140*s)+'px;width:'+(592*s)+'px;height:'+(1100*s)+'px';
 }
 function spawn(p,x,y,hero=false){
  if(reduced.matches||document.hidden)return;
  if(loose.length>=22){if(!hero)return;loose.shift()}
  if(!fall){
   fall=canvas(592*D,1100*D);fall.setAttribute('aria-hidden','true');fall.className='hs4s-parts';document.body.append(fall);
   pen=fall.getContext('2d');locate()
  }
  const dir=x<200?1:-1,low=y>415;
  const rng=()=>Math.random()-.5;
  partsArt(p);
  if(!split)x=mapped(x,y);
  loose.push({p,x,y,hero,z:1,age:0,hits:0,bounces:0,
   vx:hero?dir*(low?144:99)+rng()*27:rng()*370,
   vy:hero?(low?(p.id==='cell'?-556:-617):-181)+rng()*42:-139+rng()*189-(low?90:0),
   vz:hero?(p.id==='cell'?562:p.lens?647:632):296+156*rng(),
   ax:hero?-.17:0,ay:hero?-.15*dir:0,az:0,wx:hero?1.13+rng()*.2:rng()*18,wy:hero?dir*.92:rng()*16,wz:hero?dir*(1.46+rng()*.52):rng()*14});
  if(!frame){last=0;frame=requestAnimationFrame(step)}
 }
 function advance(b,dt){
  b.age+=dt;
  const material=b.p.id==='cell'?.16:b.p.id==='glass'||b.p.dirt?.12:b.hero?.39:.27;
  const drag=Math.exp(-dt*(b.hero?.23:1.04));
  b.vx*=drag;b.wx*=drag;b.wy*=drag;b.wz*=drag;
  b.vy+=1070*dt;b.vz-=1490*dt;
  b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;
  b.ax+=b.wx*dt;b.ay+=b.wy*dt;b.az+=b.wz*dt;
  const extentX=.5*(abs(cos(b.az))*b.p.w+abs(sin(b.az))*b.p.h);
  if(b.z<0&&b.vz<0){
   b.z=0;
   if(b.vz<-75){
    b.vz*=-material;b.wx*=-.59;b.wy+=b.vx*.008;b.wz*=.76;b.vx*=.81;
    if(b.hero&&!b.hits++&&!S.off&&!S.asleep)sound('press')
   }else{b.vz=0;b.wx*=.94;b.wy*=.96}
  }
  if(b.hero&&b.bounces===0&&b.y>H-42&&b.vy>0){
   b.y=H-42;b.vy=-min(224,b.vy*material);b.vx*=.71;b.bounces++;
   b.wz*=-.74;b.wx*=-1.26;b.vz=max(b.vz,117);
   if(!S.asleep&&!S.off)sound('press')
  }
  if(b.hero&&((b.x>W-extentX&&b.vx>0)||(b.x<extentX&&b.vx<0))){b.vx*=-.54;b.wz*=-.86}
 }
 function clearAir(){
  if(frame)cancelAnimationFrame(frame);
  frame=0;last=0;loose.length=0;
  if(fall){fall.remove();fall.width=fall.height=1;fall=pen=null}
 }
 function step(now){
  frame=0;
  if(reduced.matches||document.hidden||!pressOn())return clearAir();
  let elapsed=last?min(.065,(now-last)/1000):.001;last=now;
  while(elapsed>0){
   const dt=min(elapsed,1/120);for(const b of loose)advance(b,dt);elapsed-=dt
  }
  pen.setTransform(D,0,0,D,96*D,140*D);pen.clearRect(-96,-140,592,1100);
  for(let i=loose.length-1;i>=0;i--){
   const b=loose[i];
   if(b.age>3||b.y>962+b.p.h||(!b.hero&&b.age>1.17))loose.splice(i,1)
  }
  loose.sort((a,b)=>a.z-b.z);
  for(const b of loose){
   pen.globalAlpha=b.hero?clamp((927-b.y)/77):clamp((1.17-b.age)*4);
   if(b.hero)flex(pen,b);renderBody(pen,b)
  }
  if(loose.length)frame=requestAnimationFrame(step);else clearAir()
 }
 function eject(d,part){
  if(part){
   lost.add(part.id);boardLayer();
   spawn(part,part.x,part.y,true);
  }
  if(reduced.matches)return;
  const count=part?5:d.times===10?6:3;
  for(let n=0;n<count;n++){
   const t=d.phase+n*tau/count,l=14+Math.random()*12;
   const p=n===0&&d.times>=10?screw:n===1&&part?blue:{w:5+Math.random()*8,h:6,dirt:true};
   spawn(p,d.x+l*cos(t),d.y+.6*l*sin(t))
  }
 }


 let nextFlash=0,lastLens=-Infinity;
 function cancel(){clearTimeout(repair);stopRepeat();held=null;liftPalm()}
 function restore(d,instant=false){
  const i=dents.indexOf(d);if(i<0)return;
  stopTween(d);
  if(d.part&&lost.delete(d.part.id)){
   boardLayer();
   for(let j=loose.length-1;j>=0;j--)if(loose[j].p===d.part)loose.splice(j,1);
  }
  function finish(){
   const j=dents.indexOf(d);
   if(j===-1)return;
   dents.splice(j,1);repaint(d);health();
   if(!dents.length){ink.clearRect(0,0,N,M);sample=undefined;if(!glass.length)plate=pc=undefined}
  }
  d.removing=true;
  if(instant||reduced.matches){finish();return}
  tween(d,0,350,finish)
 }
 function restoreAll(){
  stopScene();clearAir();cancel();clearTimeout(nextFlash);fingers.clear();lastLens=-Infinity;
  arm(false);fixSplit();runTap=null;glass.length=0;liftPalm(true);resetRails();previousTouch=null;
  clearFaults();for(const d of dents)stopTween(d);dents.length=0;
  ink.clearRect(0,0,N,M);sheet.dataset.depth='0';sheet.dataset.holes='0';sheet.dataset.detached='';
  if(plate)plate.width=plate.height=1;
  sample=plate=pc=undefined;health();queueDraw(true);
  lost.clear();root.querySelectorAll('.pressBed canvas').forEach(x=>x.remove())
 }
 function stopTween(d){if(d.timer)cancelAnimationFrame(d.timer);d.timer=0}
 function tween(d,to,ms,callback){
  stopTween(d);
  const from=d.level,start=performance.now();
  if(reduced.matches||from===to||document.hidden){d.level=to;repaint(d);callback?.();return}
  let before=-100;
  const tick=now=>{
   const f=clamp((now-start)/ms);
   if(now-before>25||f===1){
    before=now;d.level=from+(to-from)*(1-(1-f)**2);repaint(d)
   }
   if(f<1)d.timer=requestAnimationFrame(tick);
   else{d.timer=0;callback?.()}
  };
  d.timer=requestAnimationFrame(tick)
 }

 // Fractures live in material coordinates. The same edge is used to break
 // the substrate, punch the back shell and shape the fragments coming off it.
 const X=38.636,Y=144.5,SW=323.232,SH=485;
 const random=seed=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const seeds=(d,n=0)=>random((d.phase*78587|0)+n);
 const startLoss=d=>d.part?d.part.pops:10;
 const depth=d=>max(0,d.times-startLoss(d));
 const hitsGlass=(x,y)=>x>=X&&x<=X+SW&&y>=Y&&y<=Y+SH;
 const stroke=(g,p,w,c)=>{g.lineWidth=w;g.strokeStyle=c;g.stroke(p)};
 const paint=(g,p,c)=>{g.fillStyle=c;g.fill(p)};
 function contour(d,r,ox=0,oy=0){
  const ring=new Path2D(),corners=[],steps=37,rnd=seeds(d,23);
  for(let i=0;i<steps;i++){
   const a=tau*(i+rnd()*.55)/steps,s=r*(.875+.203*rnd()+.104*cos(5*a+d.phase)+.056*sin(9*a));
   const u=ox+cos(a)*s*1.04,v=oy+sin(a)*s*.92;
   if(!i)ring.moveTo(u,v);else ring.lineTo(u,v);
   corners.push([u,v])
  }
  ring.closePath();return {ring,corners}
 }
 function debris(kind,x,y,rad,tx=x,ty=y){
  if(reduced.matches||loose.length>=22||document.hidden)return;
  const w=rad*2,h=rad*2;
  const shape=contour({phase:8*Math.random()},rad*.82);
  const pts=shape.corners.filter((_,i)=>!(i%(kind==='glass'?2:4)));
  const front=canvas(72,72),back=canvas(72,72);
  for(const pic of [front,back]){
   const g=pic.getContext('2d');g.scale(72/w,72/h);g.translate(rad,rad);
   polygon(g,pts);g.clip();
   if(kind==='glass'){
    dome(g,0,0,rad,pic===front?['#c6daea','#859ec0','#4c5576','#161726']:['#8397ca','#384e9c','#151a35']);
    const rand=seeds({phase:rad},77);
    for(let i=0;i<70;i++){g.fillStyle=i%2?'#fdfde926':'#03070d26';g.fillRect((rand()-.5)*rad*1.6,(rand()-.5)*rad*1.6,.24,.21)}
   }else if((pic===front||kind==='chip')&&plate&&loaded){
    g.drawImage(plate,(tx-rad)*D,(ty-rad)*D,w*D,h*D,-rad,-rad,w,h)
   }else{
    g.fillStyle=kind==='foil'?'#9e5632':'#184c40';g.fill();
    g.lineWidth=2;g.strokeStyle='#c68138';g.strokeRect(-.65*rad,-.68*rad,1.02*rad,1.08*rad);
    dome(g,rad*.18,rad*.36,2.1,['#fff3af','#bf8337','#5c321a'])
   }
   polygon(g,pts);g.lineWidth=1.6;g.strokeStyle=kind==='glass'?'#687794':'#97a899';g.stroke()
  }
  spawn({id:kind,w,h,t:kind==='glass'?3.2:3.7,ring:pts,r:0,front,back,fragment:true},x,y);
 }
 function wire(g,x,y,u,v,bend,color){
  const p=new Path2D();p.moveTo(x,y);p.quadraticCurveTo((x+u)*.5+bend,(y+v)*.5+bend*.7,u,v);
  g.lineCap='round';stroke(g,p,3.8,'#080708e8');stroke(g,p,2.55,color);
  g.save();g.translate(-.38,-.55);stroke(g,p,.68,'#ffe1abbe');g.restore();
  dome(g,u,v,1.35,['#fff0c1','#ffac54','#763813'])
 }
 function rearBreach(d){
  const n=depth(d);return n<6?0:min(79,6+(n-6)*4.6)
 }
 function breachCenter(d){
  return [d.x+(d.dx||0),d.y+(d.dy||0)]
 }
 function gouge(g,d){
  const n=depth(d);if(!n)return;
  const [x,y]=breachCenter(d),rnd=seeds(d,130);
  const hole=rearBreach(d),r=min(87,4+n*4.85),t=hole?min(r-5,hole+6):max(0,r-9);
  g.save();g.translate(x,y);g.lineJoin='round';
  // Fracture the gold contacts first. Copper foil folds back from the green laminate.
  for(let i=0;i<8;i++){
   const a=(i+rnd())*pi/4,c=cos(a),s=sin(a),p=new Path2D();
   p.moveTo(0,0);
   const length=r+9+rnd()*18;
   for(let j=1;j<=7;j++){
    const l=length*j/7,k=(rnd()-.5)*8;p.lineTo(l*c-s*k,l*s+c*k)
   }
   stroke(g,p,2.3,'#090809ea');g.save();g.translate(-.52,-.65);stroke(g,p,.68,'#fcde9199');g.restore()
  }
  const {ring,corners}=contour(d,r);
  g.shadowColor='#080509bb';g.shadowBlur=5;g.shadowOffsetY=3;stroke(g,ring,6,'#110e0edb');
  g.shadowColor='transparent';g.shadowBlur=g.shadowOffsetY=0;
  stroke(g,ring,3.3,'#377361');paint(g,ring,'#53331d');
  g.save();g.clip(ring);paintSprite(g,[563,0,234,417],-r*1.4,-r*1.4,r*2.8,r*2.8);g.restore();
  for(let i=0;i<corners.length;i++){
   const [u,v]=corners[i],[a,b]=corners[(i+1)%corners.length];
   polygon(g,[[u,v],[a,b],[a*.72+1,b*.76+2],[u*.72+1,v*.76+2]]);
   const hue=g.createLinearGradient(u,v,u*.73,v*.73);
   hue.addColorStop(0,'#83c8adab');hue.addColorStop(.24,rnd()<.48?'#356954ae':'#c47e42d6');hue.addColorStop(.64,'#3f251dbb');hue.addColorStop(1,'#0e1114ce');
   g.fillStyle=hue;g.fill();
   g.beginPath();g.moveTo(u,v);g.lineTo(a,b);g.strokeStyle=v>0?'#ffd18d':'#7b573b';g.lineWidth=.85;g.stroke()
  }
  if(t>0){
   g.save();g.clip(ring);
   for(let j=0;j<20;j++){
    const a=pi*.1*j+sin(j)*.08,u=cos(a)*r*.9,v=sin(a)*r*.78;
    if(j%3===0)dome(g,u,v,min(2.4,r*.074),['#f5dab5','#d08842','#522713','#121114'])
   }
   g.restore();
   const p=contour(d,t).ring;
   const shade=g.createLinearGradient(0,-t,0,t);
   shade.addColorStop(0,'#090b0e');shade.addColorStop(.64,'#333136');shade.addColorStop(1,'#595552');
   paint(g,p,shade);stroke(g,p,3.4,'#0e0b0b');
   g.save();g.clip(p);g.rotate(-.43);
   for(let j=-1;j<3;j++){
    const path=new Path2D();path.moveTo(-t*1.3,j*4-4);path.lineTo(-.25*t,j*4-4);
    path.lineTo(.18*t,j*4+4);path.lineTo(t*1.3,j*4+4);
    stroke(g,path,3.5,'#301807');stroke(g,path,2.2,'#db873f');stroke(g,path,.8,'#faca80')
   }
   g.restore();
  }
  if(hole){
   const h=contour(d,hole).ring;
   stroke(g,h,6,'#77716c');stroke(g,h,4,'#252328');paint(g,h,'#030304');
   if(!d.glass){
    g.globalCompositeOperation='destination-out';paint(g,h,'black');g.globalCompositeOperation='source-over'
   }
  }
  if(n>2){
   for(let i=0;i<6;i++){
    const a=pi*(i*.31+d.phase*.23),u=cos(a)*r,v=sin(a)*r*.9;
    wire(g,u,v,u*(.35+.37*rnd()),v*(.34+.42*rnd())+rnd()*6,5*sin(i+n*.58),['#d58642','#de4932','#272833','#c67842','#e2a543','#1e2025'][i])
   }
  }
  g.restore()
 }
 function brokenPCB(g,all){
  const damaged=all.filter(d=>depth(d)>0);
  if(!damaged.length)return;
  g.save();
  // Only uncover the mounting plate in tears, leaving the neighbouring clay intact.
  const mask=new Path2D();
  for(const d of damaged){
   const [x,y]=breachCenter(d);
   const r=min(101,12+depth(d)*6);
   mask.addPath(contour(d,r,x,y).ring)
  }
  g.clip(mask);
  for(const d of damaged)gouge(g,d);
  g.restore()
 }




 // The screen is made of pressed graphite and blue glass-clay with thin layers
 // of pigment below it. A common height field joins overlapping hits. The
 // material belongs to the screen, independent of the current application.
 const glass=[],lensCover=canvas(1,1);
 lensCover.className='shattered4';lensCover.setAttribute('aria-hidden','true');display.append(lensCover);
 const pigments=[[41,48,68],[61,77,125],[88,128,175],[162,178,193],[28,49,118],[77,158,181],[162,83,115],[202,163,91],[39,44,56]];
 let relief=null,previousTouch=null;
 const K=min(D,1.66),GW=Math.round(SW*K),GH=Math.round(SH*K);
 function allocate(){
  if(relief)return;
  lensCover.width=GW;lensCover.height=GH;
  const g=lensCover.getContext('2d'),n=GW*GH;
  relief={g,img:g.createImageData(GW,GH),z:new Float32Array(n),color:new Uint8Array(n),cov:new Uint8Array(n),grit:new Float32Array(n)};
  const rnd=random(71437);
  for(let j=0,k=0;j<GH;j++)for(let i=0;i<GW;i++,k++){
   const u=i/K,v=j/K;
   relief.grit[k]=(rnd()-.5)*.37+.11*sin(.19*u+.3*v+cos(v*.63))+.069*cos(.19*v-.3*u)+.1*sin(3.1*Math.hypot(u-101+.07*v,v+92)+.95*cos(u*.16))
  }
 }
 // Stroke a tapered trench or extrusion. Material removed at the centre
 // builds up on either side. A drag leaves a continuous groove under the finger.
 function sweep(x1,y1,x2,y2,r1,r2,mat,style=0){
  const {z,color,cov,grit}=relief;
  const u=(x1-X)*K,v=(y1-Y)*K,dx=(x2-x1)*K,dy=(y2-y1)*K;
  const inv=1/(dx*dx+dy*dy+.0001),reach=max(r1,r2)*K*1.52+1;
  const lo=max(0,(min(u,u+dx)-reach)|0),hi=min(GW-1,Math.ceil(max(u,u+dx)+reach));
  const top=max(0,(min(v,v+dy)-reach)|0),bot=min(GH-1,Math.ceil(max(v,v+dy)+reach));
  for(let j=top;j<=bot;j++){
   let k=j*GW+lo;
   for(let i=lo;i<=hi;i++,k++){
    const t=clamp(((i-u)*dx+(j-v)*dy)*inv),r=r1+t*(r2-r1);
    const ax=i-u-t*dx,ay=j-v-t*dy,d2=ax*ax+ay*ay;
    if(d2>2.25*K*K*r*r)continue;
    const f=sqrt(d2)/(r*K)+grit[k]*.061;
    let h=0,alpha=0,m=mat;
    if(style===0){
     const lip=max(0,1-((f-.65)*1.71)**2);
     h=(.34*lip-.96*max(0,1-f*2.15)**1.45)*r;
     alpha=clamp((1.22-f)*2.1)*min(1,r*.78);
     if(f<.31)m=8
    }else if(style===1){
     const profile=max(0,1-f*f);
     h=.71*r*sqrt(profile);
     alpha=clamp((1.07-f)*6);
    }else{
     const gap=(f-.93)*4.5;
     h=(.22*max(0,1-gap*gap)**2-.48*max(0,1-f*f)**2)*r;
     alpha=clamp((1.18-f)*3)*(.29+.45*max(0,1-gap*gap))
    }
    if(alpha<=.001)continue;
    if(style===1?((h>z[k]||z[k]<0)&&alpha>.08):abs(h)*alpha>=abs(z[k])*.81||alpha*235>cov[k]){
     z[k]=h+grit[k]*min(.53,r*.19);color[k]=m;cov[k]=max(cov[k],alpha*255)
    }
   }
  }
 }
 function drawRelief(g){
  const {z,color,cov,img,grit}=relief,b=img.data;
  for(let j=1;j<GH-1;j++){
   for(let i=1,k=j*GW+1;i<GW-1;i++,k++){
    if(!cov[k])continue;
    const dx=(z[k+1]-z[k-1])*.52*K,dy=(z[k+GW]-z[k-GW])*.52*K;
    const norm=1/sqrt(1+dx*dx+dy*dy);
    const light=clamp((.48*dx+.57*dy+.71)*norm);
    const spec=max(0,(.25*dx+.315*dy+.905)*norm);
    const a=clamp(1+.12*min(z[k],0),.18,1);
    const diffuse=a*(.37+.83*light),hilite=clamp(52*spec**10+grit[k]*22,-16,95)*a;
    const c=pigments[color[k]],p=k*4;
    b[p]=c[0]*diffuse+hilite;b[p+1]=c[1]*diffuse+hilite;b[p+2]=c[2]*diffuse+hilite;
    b[p+3]=cov[k]
   }
  }
  g.putImageData(img,0,0)
 }
 function fissures(d){
  const n=d.times,rnd=seeds(d,902),span=min(229,7+10.2*n);
  if(d.trail){
   const {x,y}=d.trail;
   sweep(x,y,d.x,d.y,8.5,10,1,2);
   sweep(x,y,d.x,d.y,2.1,2.8,2);
  }
  if(n<6&&!d.trail)sweep(d.x,d.y,d.x,d.y,11+n*2.4,13,0,2);
  const number=n<3&&d.trail?1:min(7,2+n);
  for(let i=0;i<number;i++){
   const rng=seeds(d,1241+i*88);
   const length=span*(.69+rng()*.82),a=d.phase+i*2.413+.4*rng();
   let u=d.x,v=d.y,t=a;
   for(let j=0;j<length;){
    const step=5+rng()*9;t=.5*t+.5*a+(rng()-.5)*.98;
    const x=u+cos(t)*step,y=v+sin(t)*step;
    const w=(2.2+min(n,12)*.31)*(1-.88*j/length)*(.72+rng()*.35);
    sweep(u,v,x,y,w,max(.46,w*.8),i%3);
    if(j>24&&rng()<.28){
     const b=t+(rng()<.5?1:-1)*.92;
     sweep(u,v,u+cos(b)*16,v+sin(b)*16,w*.71,.58,0)
    }
    j+=step;u=x;v=y;
    if(u<X-6||u>X+SW+6||v<Y-6||v>Y+SH+6)break
   }
  }
  if(n>=2&&n<7&&!d.trail){
   // Compressed glass-clay flakes around the point of contact.
   for(let i=0;i<5+n;i++){
    const a=tau*rnd(),l=(.22+rnd()*.8)*(6+n*3),r=1.6+rnd()*2.9;
    const x=d.x+l*cos(a),y=d.y+l*sin(a);
    sweep(x,y,x+cos(a)*r,y+sin(a)*r,r,.53*r,i%4,1)
   }
  }
 }
 function tornLip(d,exposed){
  const n=d.times,reg=seeds(d,82),r=min(106,9+(n-6)*7.35);
  const x=d.x+(d.dx||0)*.44,y=d.y+(d.dy||0)*.44;
  const count=82,coast=[];
  const shape=new Path2D();
  for(let i=0;i<count;i++){
   const a=tau*i/count,b=d.phase;
   const folds=.056*sin(5*a+b)+.071*cos(a*3-b)+.036*sin(11*a+.5*b)+.021*cos(19*a-b);
   const len=r*(1+folds+.023*reg()),du=cos(a)*1.04,dv=sin(a)*.968;
   const u=x+len*du,v=y+len*dv,w=6.7+sin(7*a+b)*1.54+2.2*reg();
   coast.push({u,v,du,dv,w,len});shape.lineTo(u,v)
  }
  shape.closePath();exposed.addPath(shape);

  // Sample the perimeter once per polar angle. A rolled clay ridge has a
  // continuous normal across vertices, even on a tight inside corner.
  const {z,color,cov,grit}=relief;
  const span=(1.34*r+25)*K,xx=(x-X)*K,yy=(y-Y)*K;
  for(let j=max(1,Math.floor(yy-span));j<min(GH-1,yy+span);j++){
   const vy=(j-yy)/(K*.968);
   for(let i=max(1,Math.floor(xx-span));i<min(GW-1,xx+span);i++){
    const vx=(i-xx)/(K*1.04),k=j*GW+i;
    const theta=Math.atan2(vy,vx);
    const step=(theta<0?theta+tau:theta)*count/tau,ix=step|0,f=step-ix;
    const a=coast[ix%count],b=coast[(ix+1)%count];
    const radius=a.len+(b.len-a.len)*f,edge=sqrt(vx*vx+vy*vy)-radius;
    const width=14+cos(7*theta+d.phase)*2.1+sin(theta*13)*.94;
    const t=(edge+.35*grit[k])/width;
    if(t<-.23||t>1.45)continue;
    const fold=max(0,1-((t-.45)*1.59)**2);
    const crease=max(0,1-((t-.24)*11)**2);
    const pile=fold*fold*(5.6+cos(theta*9+d.phase)*.85)+max(0,1-((t-.12)*5.45)**2)*1.79;
    const h=pile-crease*.74-3.1*clamp((.087-t)*7);
    const w=clamp((1.31-t)*2.6);
    if(w<.09)continue;
    z[k]=h+.38*grit[k]+.061*sin(2.07*edge+.09*vy);
    color[k]=t<.08?8:t<.225?3:t<.31?4:t<.7?1:0;
    cov[k]=255*w
   }
  }
  for(let i=0;i<11;i++){
   const a=coast[reg()*count|0],l=14+reg()*5,u=a.u+l*a.du,v=a.v+l*a.dv;
   sweep(u,v,u+a.dv*2,v-a.du*2,1.3+reg()*1.8,1.73,i%3,1)
  }
 }

 // Thin strata tear into short curved strips. Their ends follow the local
 // shear direction, never extending across an undamaged screen.
 function delaminate(d){
  const n=d.times;if(n<3)return;
  const rand=seeds(d,523),r=n>=6?min(106,9+(n-6)*7.35):5;
  const dir=d.x>205?-1:1,sign=sin(d.phase)>0?1:-1;
  const length=min(64,21+4*n);
  const count=min(3,1+Math.floor(n/5));
  for(let k=0;k<count;k++){
   const side=k===1?-dir:dir;
   const ang=k===2?sign*1.4:sign*(.09+rand()*.32);
   const vx=cos(ang)*side,vy=sin(ang);
   for(let j=0;j<3;j++){
    const scale=length*(.55+rand()*.5)*(k===2?.57:1);
    const w=2.38+rand()*1.26,c=[[4,5,3],[6,7,3],[2,4,5]][k][j];
    const along=s=>r*.77+s*scale,across=s=>6*(j-1)+2.5*sin(5*s+.8*k)+4*s*s;
    const px=s=>d.x+along(s)*vx-across(s)*vy,py=s=>d.y+along(s)*vy+across(s)*vx;
    for(let i=0;i<14;i++){
     const a=i/14,b=(i+1)/14;
     sweep(px(a),py(a),px(b),py(b),w*(1-a*.41),w*(1-b*.4),c,1)
    }
    if(j===1)sweep(px(1)+vx*7,py(1)+vy*7,px(1)+vx*9,py(1)+vy*9,1.93,1.1,c,1)
   }
  }
 }
 function fracturedScreen(){
  if(!glass.length){lensCover.width=lensCover.height=1;relief=null;return}
  allocate();
  const {g,img,cov,z}=relief;
  z.fill(0);cov.fill(0);img.data.fill(0);
  const mask=new Path2D(),exposed=glass.filter(d=>d.times>=6);
  for(const d of glass)fissures(d);
  for(const d of glass)delaminate(d);
  for(const d of exposed)tornLip(d,mask);
  g.setTransform(1,0,0,1,0,0);drawRelief(g);
  g.setTransform(GW/SW,0,0,GH/SH,-X*GW/SW,-Y*GH/SH);
  if(exposed.length){
   if(!plate)boardLayer();
   g.save();g.clip(mask);g.drawImage(plate,0,0,W,H);brokenPCB(g,exposed);
   g.lineJoin='round';stroke(g,mask,24,'#06040845');stroke(g,mask,12,'#08061280');stroke(g,mask,5,'#060608a7');g.restore();
  }
 }


 function hitGlass(x,y,drag){
  if(x<X||x>X+SW||y<Y||y>Y+SH)return;
  let d,range=drag?46:37;
  for(const a of glass){
   const l=dist(a,x,y);if(l<range){range=l;d=a}
  }
  if(!d){
   if(glass.length>=12)d=glass.reduce((a,b)=>dist(a,x,y)<dist(b,x,y)?a:b);
   else{d={x,y,times:0,phase:Math.random()*tau,glass:true};glass.push(d)}
  }
  if(drag&&previousTouch&&d.times===0&&dist(previousTouch,x,y)<95)d.trail=previousTouch;
  if(drag)previousTouch={x,y};
  d.times++;load();
  const through=d.times>10;
  strike(d,x,y,drag);
  for(let i=0;i<(drag?1:through?3:d.times<3?1:3);i++)debris(through?'chip':'glass',x+Math.random()*12-6,y,2.2+Math.random()*(through?10:5.7));
  if(!drag||d.times%2===0)impact(through?'snap':'shatter');
  queueDraw(true);
 }




 const body4=canvas(1,1),lay=canvas(1,1);
 body4.className='wreck4';body4.setAttribute('aria-hidden','true');bed.after(body4);
 const zones=document.createElement('div');zones.className='squeeze4';zones.setAttribute('aria-hidden','true');
 body4.after(zones);

 // Spring-damper rails in chassis coordinates. A rigid glass carrier spans the
 // narrow side rails. The two sides share a cross-member at each station.
 const bars=26,pitch=H/(bars-1);
 const rail=()=>({q:new Float32Array(bars),v:new Float32Array(bars),rest:new Float32Array(bars),a:new Float32Array(bars)});
 const rails=[rail(),rail()];
 let tension=0,queued=0,refract=false,wear=0,mode=false,torn=false;
 let lastStrike=0,jerk,shock,shellDirty=true,inMotion=false,railTime=0;
 const limitRail=6.2;
 function sampleRail(i,y){
  const k=clamp(y/pitch,0,bars-1.0001),j=k|0,t=k-j,b=rails[i].q;
  return b[j]+t*(b[j+1]-b[j])
 }
 const offset=(x,y)=>sampleRail(x<200?0:1,y)*clamp((abs(x-200)-54)/123);
 const mapped=(x,y)=>x+offset(x,y);
 function pos(e){
  const r=root.getBoundingClientRect(),px=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height;
  return {x:hitsGlass(px,y)?px:px-offset(px,y),y}
 }
 function yieldRails(){
  for(let i=0;i<2;i++){
   const r=rails[i];r.rest.fill(0);
   for(const a of [...dents,...glass]){
    if(a.removing)continue;
    const edge=i?W-a.x:a.x;
    const effective=clamp((a.times-(a.glass?4:3))/(a.glass?18:19));
    const set=(i?-1:1)*effective**1.4*4.85*Math.exp(-edge/107);
    for(let j=0;j<bars;j++){
     const delta=(j*pitch-a.y)/78;
     r.rest[j]+=set*Math.exp(-delta*delta*.62)
    }
   }
   for(let j=0;j<bars;j++)r.rest[j]=clamp(r.rest[j],-4.1,4.1);
  }
  if(reduced.matches){
   for(const r of rails){r.v.fill(0);r.q.set(r.rest)}
   inMotion=false
  }else inMotion=true
 }
 function punchRail(x,y,load,dx=0){
  if(split||reduced.matches||document.hidden)return;
  for(let i=0;i<2;i++){
   const r=rails[i],edge=i?W-x:x,sgn=i?-1:1;
   const impulse=(sgn*load+clamp(dx,-38,38))*Math.exp(-edge/127);
   for(let j=0;j<bars;j++){
    const s=(y-j*pitch)/51;
    r.v[j]=clamp(r.v[j]+impulse*Math.exp(-.5*s*s),-114,114)
   }
  }
  inMotion=true;queueDraw(false,false)
 }
 function integrateRails(now){
  if(!inMotion)return;
  let left=railTime?clamp((now-railTime)/1000,.002,.05):.009;
  railTime=now;let speed=0;
  while(left>0){
   const dt=min(1/180,left);left-=dt;speed=0;
   for(let k=0;k<2;k++){
    const r=rails[k],q=r.q,other=rails[1-k].q;
    for(let i=0;i<bars;i++){
     const a=q[max(0,i-1)],b=q[min(bars-1,i+1)];
     const bend=q[max(0,i-2)]-4*a+6*q[i]-4*b+q[min(bars-1,i+2)];
     r.a[i]=645*(r.rest[i]-q[i])+480*(a+b-2*q[i])-142*bend+96*(other[i]-q[i])-36*r.v[i]
    }
   }
   for(const r of rails)for(let i=0;i<bars;i++){
    r.v[i]+=r.a[i]*dt;
    r.q[i]=clamp(r.q[i]+r.v[i]*dt,-limitRail,limitRail);
    speed=max(speed,abs(r.v[i]))
   }
  }
  inMotion=speed>.6&&!reduced.matches&&!document.hidden;
  if(!inMotion){
   railTime=0;for(const r of rails)r.v.fill(0)
  }
 }
 function resetRails(){
  inMotion=false;railTime=0;for(const r of rails)for(const a of Object.values(r))a.fill(0);
  root.dataset.rail='0'
 }
 const rig=['power','mute','up','down'].flatMap((key,i)=>{
  const y=[16,130,195,251][i],x=i?14:303;
  return [[root.querySelector('.cap-'+key),x,y],[root.querySelector('[data-hs4s-key='+key+']'),x,y]]
 });
 function pose(active){
  root.classList.toggle('fold4',active);
  for(const [el,x,y] of rig){
   if(el)el.style.transform=active?'translateX(calc(var(--frame4) * '+offset(x,y).toFixed(3)+'))':''
  }
  if(!active)homeKey.style.removeProperty('transform')
 }


 function watchWidth(){
  root.style.setProperty('--frame4',root.getBoundingClientRect().width/W+'px')
 }
 watchWidth();
 if(window.ResizeObserver)new ResizeObserver(watchWidth).observe(root);else window.addEventListener('resize',watchWidth);
 function mixSkin(){
  if(!image.naturalWidth)return;
  if(lay.width!==N){
   lay.width=body4.width=N;lay.height=body4.height=M;
   pose(true)
  }
  const g=lay.getContext('2d');
  g.setTransform(D,0,0,D,0,0);g.clearRect(0,0,W,H);
  g.save();
  // Leave the volume rocker and the top key on their original independent layers.
  g.beginPath();g.rect(0,0,W,H);g.rect(265,0,77,13.1);g.rect(0,108,11.3,188);g.clip('evenodd');
  g.drawImage(image,-.007*W,-.041*H,W*1.014,H*1.112);g.restore();
  g.drawImage(sheet,0,0,W,H);
  const broken=dents.filter(d=>depth(d)>0);
  if(broken.length){
   g.save();

   // Independent Home socket.
   const safe=new Path2D();safe.roundRect?safe.roundRect(11,14,377,758,61):safe.rect(13,15,374,756);
   safe.moveTo(244,698);safe.arc(200,698,44,0,tau);
   g.clip(safe,'evenodd');
   for(const d of broken){
    const n=depth(d);if(n<2)continue;
    const r=min(109,37+n*3.1);
    const p=contour(d,r,d.x,d.y).ring;
    g.save();g.clip(p);if(plate){
     g.drawImage(plate,0,0,W,H);
     g.globalCompositeOperation='multiply';g.fillStyle='#cec8cc';g.fillRect(0,0,W,H);g.globalCompositeOperation='source-over'
    }
    stroke(g,p,13,'#04050be0');stroke(g,p,7,'#171315');stroke(g,p,3,'#635a57');g.restore()
   }
   brokenPCB(g,broken);g.restore()
  }

 }
 function drawRails(){
  if(lay.width<2)return;
  const g=body4.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,N,M);
  let peak=0;
  g.drawImage(lay,0,0);
  // Only redraw the rail and adjacent 29 units of putty. Near Home and the
  // receiver nothing is stretched, even when the frame has yielded.
  const span=roundD(42),step=roundD(2);
  function roundD(v){return Math.round(v*D)}
  for(let i=0;i<2;i++){
   const start=i?N-span:0;
   g.clearRect(start,0,span,M);
   for(let j=0;j<M;j+=step){
    const shift=sampleRail(i,(j+step*.5)/D),h=min(step,M-j);
    peak=max(peak,abs(shift));
    g.drawImage(lay,start,j,span,h,i?start:shift*D,j,span+(i?1:-1)*shift*D,h)
   }
  }
  root.dataset.rail=peak.toFixed(2)
 }
 function queueDraw(screen=false,material=true){
  refract=refract||screen;shellDirty=shellDirty||material;
  if(queued||split)return;
  queued=requestAnimationFrame(now=>{
   queued=0;if(split)return;
   if(refract){refract=false;fracturedScreen()}
   integrateRails(now);
   if(torn||tension||inMotion){
    if(shellDirty||lay.width<2){mixSkin();shellDirty=false}
    drawRails();pose(lay.width>1)
   }else if(lay.width>1){
    resetRails();pose(false);lay.width=lay.height=body4.width=body4.height=1
   }
   if(inMotion)queueDraw(false,false)
  })
 }


 function health(){
  let score=0,stress=0;
  for(const d of [...dents,...glass]){
   if(d.removing)continue;
   const n=d.times;
   const harm=d.glass?min(75,n*2.95):max(0,n-7)*1.25+(d.part&&lost.has(d.part.id)?(d.part.id==='A5'?9:5):0);
   score+=harm;const force=max(0,n-(d.glass?0:6))*(d.glass?1.18:1);
   stress+=force;
  }
  tension=stress;torn=dents.some(d=>!d.removing&&depth(d)>0);
  yieldRails();
  const next=score>=56?4:score>=30?3:score>=14?2:score>=5?1:0;
  wear=next;root.dataset.fault=String(wear);
  root.dataset.through=String([...dents,...glass].filter(d=>rearBreach(d)>0&&!d.removing).length);
  root.dataset.glass=String(glass.length);
  root.dataset.bend=String(Math.round(min(100,stress*100/30)));
  if(!score)clearFaults()
  queueDraw()
 }
 function arm(on,quiet=false){
  if(!on)smashSession=false;
  if(mode===on)return;
  clearTimeout(northTimer);mode=on;root.classList.toggle('rage4',on);
  if(on){
   if(!quiet&&!S.asleep&&!S.off)notify('Зажми экран · Home — выход');
   announce('Можно разбить стекло. Нажми Home для выхода или удерживай для ремонта')
  }
 }

 // The screen moves locally with a finger; other UI and input stay responsive.
 const finger=canvas(208,208);finger.className='softThumb4';finger.setAttribute('aria-hidden','true');root.append(finger);
 let palm=null,pressFrame=0;
 function thumbTexture(){
  const g=finger.getContext('2d'),im=g.createImageData(208,208),p=im.data;
  const h=(x,y)=>{
   const u=(x+.1*y)/98,v=y/101,t=sqrt(u*u+v*v);
   return -25*max(0,1-t*t*2)**2+5.7*max(0,1-((t-.725)*4.7)**2)**2
      +.22*max(0,1-t*1.35)*sin(2.17*Math.hypot(x-32,y+51)+1.2*sin(x*.047))
  };
  for(let y=-104,k=0;y<104;y++)for(let x=-104;x<104;x++,k+=4){
   const gx=h(x+1,y)-h(x-1,y),gy=h(x,y+1)-h(x,y-1);
   const v=.38*gx+.64*gy+h(x,y)*.012;
   p[k]=v>0?255:8;p[k+1]=v>0?243:9;p[k+2]=v>0?222:22;p[k+3]=min(164,abs(v)*126)
  }
  g.putImageData(im,0,0)
 }
 function animatePalm(now){
  pressFrame=0;const b=palm;if(!b)return;
  const dt=clamp((now-b.now)/1000,.003,.035);
  b.now=now;
  const sink=!b.up||now-b.at<62;
  b.vel+=(sink?b.force-b.deform:-b.deform)*dt*(sink?538:365);
  b.vel*=Math.exp(-dt*(sink?25:29));b.deform=clamp(b.deform+b.vel*dt);
  const a=b.deform;
  finger.style.opacity=String(a);
  finger.style.transform='translate(-50%,-50%) rotate('+b.tilt+'rad) scale('+(.68+.48*a+b.speed*.18)+','+(.68+.41*a-b.speed*.075)+')';
  if(sink||a>.009){if(b.up||abs(a-b.force)>.003||abs(b.vel)>.015)pressFrame=requestAnimationFrame(animatePalm)}
  else{finger.style.opacity='0';palm=null}
 }
 function compress(x,y,e,soft=false){
  if(split||document.hidden||reduced.matches||!pressOn())return;
  if(!finger.dataset.ready){thumbTexture();finger.dataset.ready='1'}
  const now=performance.now(),b=palm;
  const span=hypot2(b?x-b.x:0,b?y-b.y:0);
  const force=soft?.52:clamp(.65+.4*(e.pressure||.5),.64,1);
  palm={at:now,now,x,y,force,up:false,deform:b?b.deform:.14,vel:2,
    speed:span>0&&b&&!b.up?clamp(span/60):0,tilt:b&&!b.up?Math.atan2(y-b.y,x-b.x):.2};
  finger.style.left=x*.25+'%';finger.style.top=y*100/H+'%';
  if(!pressFrame)pressFrame=requestAnimationFrame(animatePalm)
 }
 const hypot2=Math.hypot;
 function liftPalm(force=false){
  if(force){cancelAnimationFrame(pressFrame);pressFrame=0;palm=null;finger.style.opacity='0';return}
  if(!palm)return;palm.up=true;if(!pressFrame)pressFrame=requestAnimationFrame(animatePalm)
 }
 const ripples=new Map();
 function clearFaults(){
  for(const a of ripples.values())a.cancel();ripples.clear();
  jerk?.cancel();shock?.cancel()
 }
 function jolt(x,y){
  if(!wear||S.off||S.asleep||reduced.matches||document.hidden||!mode||!permitted())return;
  const now=performance.now();if(now-lastStrike<87)return;lastStrike=now;
  const r=root.getBoundingClientRect(),s=r.width/W;
  const k=wear,duration=140+42*k;
  // A dent travels outwards only to nearby icons. Loss of signal is a
  // stepped rebound, with no full-screen flashes or filter on text fields.
  for(const el of stage.querySelectorAll('.view:not([inert]) .app,.view:not([inert]) .lock-clock')){
   const b=el.getBoundingClientRect();if(!b.width)continue;
   const dx=(b.x+b.width*.5-r.x)/s-x,dy=(b.y+b.height*.5-r.y)/s-y;
   const l=hypot2(dx,dy),weight=clamp(1-l/(90+24*k));
   if(!weight||!el.animate)continue;
   const u=dx/(l+4),v=dy/(l+4),a=(3+3*k)*weight;
   const squish={scale:(1+.015*a)+' '+(1-.024*a),rotate:(u*.6*a)+'deg',translate:(-u*a*s)+'px '+((1.2-v)*a*s)+'px'};
   const rest={scale:'1 1',rotate:'0deg',translate:'0px 0px'};
   ripples.get(el)?.cancel();
   const anim=el.animate([rest,{...squish,offset:.21},{...squish,offset:.23+.075*k},
    {scale:'.99 1.02',rotate:(-u*.055*a)+'deg',translate:'0px '+(-a*.16)+'px',offset:.79},rest],
    {duration,delay:l*.26,easing:k>2?'steps('+(13-k)+',end)':'ease-out'});
   ripples.set(el,anim);const clean=()=>{if(ripples.get(el)===anim)ripples.delete(el)};
   anim.onfinish=anim.oncancel=clean
  }
  if(lensCover.animate){
   jerk?.cancel();
   lensCover.style.transformOrigin=((x-X)/SW*100)+'% '+((y-Y)/SH*100)+'%';
   jerk=lensCover.animate([{scale:'.991 1.012'},{scale:'1.007 .996',offset:.47},{scale:'1 1'}],{duration:187,easing:'ease-out'})
  }
 }


 function impact(k){
  if(!S.asleep&&!S.off){sound(k);feedback.haptic('hardware')}
 }
 function strike(d,x,y,drag){
  if(depth(d)){
   const v=depth(d),w=min(.8,.12*v);
   d.dx=clamp((x-d.x)*w,-22,22);d.dy=clamp((y-d.y)*w,-25,25);
   if(v>2&&!d.glass&&v%2===0)debris('foil',x,y,9+Math.random()*9)
  }
  if(!d.glass&&depth(d)>0&&permitted())arm(true);
  if(d.glass||d.times>6){health();punchRail(x,y,drag?32:47);jolt(x,y);checkSplit(d)}
 }



 // Terminal fracture. Two independent pieces hinge around a flexible ribbon.
 // Reuse the actual punched case and cracks in both bodies, no DOM snapshots.
 let split=0,breakTick=0,breakStart=0,breakImage,hingeY=390;


 let nudge=null,closeStage=null,repairing=false;
 const floating=()=>({x:0,y:0,a:0,vx:0,vy:0,va:0});
 let halves=[floating(),floating()];
 function pull(e,h){
  if(!split||repairing)return;
  const r=root.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height;
  if(!h.drag&&Math.hypot(e.clientX-h.tx,e.clientY-h.ty)<7)return;
  if(h.half==null)return;
  const i=h.half,s=halves[i],dir=i?1:-1;h.drag=true;
  const t=performance.now(),dt=clamp((t-(h.at||t-21))/1000,.012,.08);
  const a=clamp(s.x+(x-h.fromX)*.87,-32,32),b=clamp(s.y+(y-h.fromY)*.84,-53,53);
  s.vx=clamp((a-s.x)/dt,-268,268);s.vy=clamp((b-s.y)/dt,-358,358);
  // Torque from the distance of the contact to the centre of mass.
  const leverX=x-200,leverY=y-(i?(H+hingeY)*.5:hingeY*.5);
  const twist=clamp((leverX*(b-s.y)-leverY*(a-s.x))*.000012,-.066,.066);
  s.a=clamp(s.a+twist,-.117,.117);s.x=a;s.y=b;s.va=clamp(twist/dt,-1,1);
  h.at=t;h.fromX=x;h.fromY=y;
  const gap=halves[1].y-halves[0].y;
  const extension=Math.hypot(halves[1].x-halves[0].x,111+gap)-111;
  const strain=extension+.043*max(0,dir*s.vy);
  if(split===1&&strain>21.5){finishBreak(177,hingeY);s.vy*=.22}
  nudge?.()
 }
 // Contact against the tabletop. Friction dissipates the impact instead of
 // pulling separated bodies back to a nominal pose. A connected cable only
 // resists extension. Contacts between the pieces are unilateral.
 function drift(dt){
  let moving=false;
  const heldPiece=held?.drag?held.half:-1;
  for(let t=dt;t>0;){
   const h=min(t,1/144);t-=h;
   const top=halves[0],bottom=halves[1],gap=bottom.y-top.y;
   let pull=split===1?max(0,gap-9)*63:0;
   const collision=max(0,(split===1?12:43)*-1+abs(top.a-bottom.a)*129-gap);
   pull-=collision*380;
   for(let i=0;i<2;i++){
    const s=halves[i];if(i===heldPiece)continue;
    s.vy+=(i?-pull:pull)*h;
    for(const [key,limit] of [['x',26],['y',i?(split===2?18:24):31],['a',.109]]){
     const prop='v'+key;
     s[prop]*=Math.exp(-(key==='a'?8.1:6.55)*h);
     const v=s[key]+h*s[prop],lo=key==='y'&&i?-38:-limit;
     s[key]=clamp(v,lo,limit);
     if(s[key]!==v)s[prop]*=-.23;
     if(abs(s[prop])>(key==='a'?.004:.32))moving=true;
     else s[prop]=0
    }
   }
  }
  return moving
 }


 function checkSplit(d){
  if(split||!mode||!permitted())return;
  if(depth(d)<20&&tension<57)return;
  if(!plate)boardLayer();
  let sum=0,moment=0;
  for(const a of [...dents,...glass]){
   const weight=a.times**1.35*(a.glass?2:.6);
   sum+=weight;moment+=a.y*weight
  }
  const x=clamp(d.x,80,320);hingeY=clamp(moment/max(1,sum),325,445);
  if(!glass.length||!glass.some(a=>abs(a.y-hingeY)<80))glass.push({x,y:hingeY,times:5,glass:true,phase:d.phase});
  root.dataset.glass=String(glass.length);fracturedScreen();
  // Finish all pending small tweens so the cut is stable for both pieces.
  for(const a of dents){if(!a.removing&&a.timer){stopTween(a);a.level=min(10,a.times);repaint(a)}}
  liftPalm(true);clearFaults();mixSkin();
  if(lay.width<2)return;
  cancel();split=1;breakStart=performance.now();breakImage=canvas(N,M);
  const g=breakImage.getContext('2d');
  g.setTransform(D,0,0,D,0,0);g.drawImage(lay,0,0,W,H);
  g.save();g.beginPath();g.rect(265,-1,76,15);g.clip();
  g.drawImage(image,-.007*W,-.041*H,W*1.014,H*1.112);g.restore();
  g.save();rr(g,X,Y,SW,SH,5);g.clip();
  const light=g.createLinearGradient(X,Y,X+SW,Y+SH);
  light.addColorStop(0,'#262731');light.addColorStop(.38,'#0c0d12');light.addColorStop(.67,'#181a24');light.addColorStop(1,'#040508');
  g.fillStyle=light;g.fillRect(X,Y,SW,SH);
  g.drawImage(lensCover,X,Y,SW,SH);
  // The failed panel keeps its sculpted fissures. No synthetic scan lines.
  g.restore();
  root.classList.add('split4');root.dataset.split='1';
  const fracture=new Path2D();fracture.moveTo(-10,hingeY);

  const randBreak=seeds(d,388);
  const ledge=[];
  for(let i=0;i<=44;i++){
   const u=400*i/44,v=hingeY+sin(u*.039)*12+(u-200)*.13+sin(.062*u)*5+(randBreak()-.5)*17;
   if(i===0)fracture.moveTo(u,v);else fracture.lineTo(u,v);
   ledge.push([u,v])
  }
  const portions=[-1,1].map(s=>{
   const c=canvas(N,M),k=c.getContext('2d'),path=new Path2D(fracture);
   path.lineTo(403,s<0?0:H);path.lineTo(-2,s<0?0:H);path.closePath();
   k.scale(D,D);k.clip(path);k.drawImage(breakImage,0,0,W,H);
   const p=new Path2D(fracture);
   k.lineJoin='round';
   stroke(k,p,66,'#0303077e');stroke(k,p,49,'#0e1114de');
   // Narrow cross section of each torn layer. Irregular lips of soft glass
   // over broken solder mask, contacts, and a shadowed metal backing.
   const layer=(from,to,paintFn)=>{
    const l=new Path2D();
    for(let i=0;i<ledge.length;i++){
     const [a,b]=ledge[i];l.lineTo(a,b+s*(from+2.6*sin(i*1.35)+randBreak()*4))
    }
    for(let i=ledge.length-1;i>=0;i--){
     const [a,b]=ledge[i];l.lineTo(a,b+s*(to+sin(i*1.73)*2+randBreak()*5))
    }
    l.closePath();k.save();k.clip(l);paintFn();k.restore()
   };
   layer(6,22,()=>{
    if(plate)k.drawImage(plate,0,0,W,H);
    k.fillStyle='#12151954';k.fillRect(0,0,W,H)
   });
   for(let j=1;j<ledge.length-1;j++){
    const [x,y]=ledge[j],[u,v]=ledge[j+1];
    if(randBreak()>.43){
     k.save();k.translate(x,y+s*14);k.rotate((randBreak()-.5)*1.3);
     k.shadowColor='#080509';k.shadowBlur=4;k.shadowOffsetY=3;
     if(j%3){paintSprite(k,j%2?[255,30,120,112]:[438,205,97,103],-6,-6,9+randBreak()*6,9)}
     else dome(k,1,1,4.5,['#fff3ba','#dc953c','#5d361f','#0a0a0a']);k.restore()
    }
    const a=randBreak()*6,b=randBreak()*7;
    const gradient=k.createLinearGradient(x,y,x,y+s*10);
    gradient.addColorStop(0,'#1b181b');gradient.addColorStop(.28,j%4?'#45434a':'#86684f');gradient.addColorStop(.94,'#17161a');
    polygon(k,[[x,y],[u,v],[u,v+s*(5+b)],[x,y+s*(5+a)]]);
    k.fillStyle=gradient;k.fill();
    k.save();k.translate(x,y+s*(23+randBreak()*8));
    k.rotate(Math.atan2(v-y,u-x)*.7);
    polygon(k,[[-5,0],[6,-s*4],[4,s*6],[-4,s*(3+randBreak()*8)]]);
    const shine=k.createLinearGradient(0,-s*4,1,s*5);
    shine.addColorStop(0,'#0a0c11bf');shine.addColorStop(.45,'#a5bacbb0');shine.addColorStop(.64,'#11121ab5');shine.addColorStop(1,'#22212b11');
    k.fillStyle=shine;k.fill();k.restore()
   }
   k.globalCompositeOperation='destination-in';k.drawImage(breakImage,0,0,W,H);
   return c
  });

  freePortions=()=>{for(const c of portions)c.width=c.height=1};
  const ctx=body4.getContext('2d');
  let frameStart=breakStart,lastFrame=frameStart;
  function tick(now){
   breakTick=0;if(!split)return;

   const dt=clamp((now-lastFrame)/1000,.001,.04);lastFrame=now;
   const moving=!repairing&&!reduced.matches&&drift(dt);
   const elapsed=max(0,(now-frameStart)/1000);
   const duration=repairing?.44:.64,t=reduced.matches?1:clamp(elapsed/duration);
   const phase=clamp(1-(1+elapsed*14)*Math.exp(-14*elapsed));
   const ease=reduced.matches||t===1?1:phase;
   const close=repairing?1-t*t*(3-2*t):1;
   const open=repairing?close:split>1?1:ease;
   const v=split>1?(repairing?close:ease):0;
   const stopped=v>.09;
   ctx.setTransform(D,0,0,D,0,0);ctx.clearRect(0,0,W,H);
   const tr=(i,u,h)=>{
    const dir=i?1:-1,body=halves[i],z=1-.185*open;
    const ax=(i?.027:-.041)*open+(i?-.085:.099)*v+body.a*close;
    const centre=i?(H+hingeY)*.5:hingeY*.5;
    const l=h-centre,b=u-200,arm=centre-H/2;
    const x0=200+body.x*close+dir*(5*open-13*v);
    const y0=H/2+z*arm+dir*(23*open+16*v)+body.y*close;
    return {x:x0+(b*cos(ax)-l*sin(ax))*z,y:y0+(b*sin(ax)+l*cos(ax))*z,rotate:ax,z}
   };
   const head=tr(0,175,hingeY-45),tail=tr(1,182,hingeY+41);
   // Flex cable. Its slack falls as the anchors pull apart; after a tear the
   // ends kick back with different inertia and expose their contact pads.
   const stretch=clamp((Math.hypot(head.x-tail.x,head.y-tail.y)-90)/61);
   const bow=(1-stretch)*41;
   const kick=stopped&&!reduced.matches&&!repairing?15*sin(24*elapsed)*Math.exp(-6*elapsed):0;


   function cord(a,b,dir){
    const p=new Path2D();p.moveTo(a.x,a.y);
    const q=reduced.matches?0:sin(elapsed*19)*6*(1-t);
    if(stopped)p.bezierCurveTo(a.x+7*dir,a.y+dir*27,b.x-6*dir+q,b.y-dir*20,b.x,b.y);
    else p.bezierCurveTo(a.x+bow+5,a.y+dir*(62+q),b.x-bow*.85+q,b.y-dir*43,b.x,b.y);
    ctx.save();ctx.translate(1,2);
    for(const [w,c] of [[27,'#0b0706'],[24,'#77331e'],[20,'#c36a2d'],[16,'#ffa34d'],[13,'#a04719'],[10,'#ed9238'],[6,'#ad491f'],[2,'#ffb457']]){
     stroke(ctx,p,w,c)
    }
    if(stopped){
     ctx.translate(b.x,b.y);ctx.rotate(-.16*dir);
     ctx.shadowBlur=5;ctx.shadowColor='#04030a';ctx.shadowOffsetY=1;
     paintSprite(ctx,[16,482,131,69],-15,-4,30,10);ctx.shadowBlur=0;ctx.shadowOffsetY=0;
     ctx.fillStyle='#efb258';for(let i=-5;i<=5;i++)ctx.fillRect(i*2.35-1,-1,1.4,6);
    }
    ctx.restore()
   }
   if(!stopped)cord(head,tail,1);
   else{
    cord(head,{x:head.x-21-kick,y:head.y+62+kick*.35},1);
    cord(tail,{x:tail.x+18+kick,y:tail.y-47-kick*.7},-1)
   }
   for(let i=0;i<4;i++){
    const a=tr(0,100+i*55,hingeY-50),b=tr(1,104+i*55,hingeY+60);
    const hue=['#d44a29','#423b3c','#f39e45','#c5392a'][i];
    if(stopped){
     wire(ctx,a.x,a.y,a.x-10+i*7,a.y+64+13*sin(i),(i-1)*21,hue);
     wire(ctx,b.x,b.y,b.x+i*8-22,b.y-69+20*sin(i*3),-17+i*7,hue)
    }else wire(ctx,a.x,a.y,b.x,b.y,(i-1)*32,hue)
   }
   portions.forEach((c,i)=>{
    const a=tr(i,200,hingeY);
    ctx.save();ctx.translate(a.x,a.y);ctx.rotate(a.rotate);ctx.scale(a.z,a.z);
    ctx.drawImage(c,-200,-hingeY,W,H);ctx.restore()
   });
   const home=tr(1,200,698);
   homeKey.style.transform='translate(calc(var(--frame4) * '+(home.x-200)+'),calc(var(--frame4) * '+(home.y-698)+'))';
   if(repairing&&t===1){completeRepair();return}
   if(t<1||moving)breakTick=requestAnimationFrame(tick)
  }
  nudge=()=>{if(!breakTick)breakTick=requestAnimationFrame(tick)};
  finishStage=()=>{cancelAnimationFrame(breakTick);frameStart=performance.now();tick(frameStart)};
  closeStage=()=>{repairing=true;finishStage()};
  tick(breakStart);impact('snap');
  for(let n=0;n<14;n++)debris(n%3?'glass':'chip',30+Math.random()*340,hingeY-14+Math.random()*30,6+Math.random()*13);
  announce('Телефон разломился. Удерживай Home для восстановления')
 }
 let finishStage=null,freePortions=null;
 function finishBreak(x,y){
  if(split===1){
   split=2;root.dataset.split='2';finishStage?.()
  }
  else if(!reduced.matches){
   const b=halves[y>hingeY?1:0];
   b.vx=(200-x)*2.65;b.vy=y>hingeY?305:-305;b.va=(x-200)*.013;nudge?.()
  }
  for(let i=0;i<6;i++)debris(i%2?'chip':'glass',x,y,5+Math.random()*13);

  impact('snap')
 }
 function fixSplit(){
  cancelAnimationFrame(breakTick);split=0;finishStage=null;closeStage=null;repairing=false;nudge=null;halves=[floating(),floating()];
  root.classList.remove('split4');delete root.dataset.split;
  if(breakImage)breakImage.width=breakImage.height=1;
  breakImage=null;freePortions?.();freePortions=null
 }



 let runTap=null,lastDraw=0,lastKnock=0;
 const permitted=()=>['home','lock'].includes(S.route)&&overlay.hidden&&!panel&&!homeEdit&&!currentView?._skipSetup&&!S.booting&&!S.off&&!S.asleep&&root.dataset.intro!=='true';
 function point(x,y,fromLens=false){
  const part=fromLens?parts[0]:partAt(x,y);
  let hit=part&&dents.find(a=>!a.removing&&a.part===part);
  if(!hit){
   let range=1;
   for(const a of dents){
    const l=dist(a,x,y)/max(31,depth(a)>0?min(86,45+depth(a)*3.6):0);
    if(!a.removing&&(!part||!a.part||a.part===part)&&l<range){range=l;hit=a}
   }
   if(!hit&&dents.length>=22)hit=dents.reduce((b,c)=>dist(c,x,y)<dist(b,x,y)?c:b)
  }
  return {x,y,part,hit}
 }
 function hammer(a,drag=false){
  let d=a.hit;
  if(!d){
   const p=a.part;
   if(p){const healing=dents.find(x=>x.part===p&&x.removing);if(healing)restore(healing,true)}
   d=makeDent(p?p.x:a.x,p?p.y:a.y,p);dents.push(d)
  }
  if(d.part?.lens&&!drag){
   const now=performance.now();
   if(now-lastLens>1150&&!lost.has('camera')&&d.times<5){
    nextFlash=setTimeout(()=>{if(!lost.has('camera')&&!document.hidden)flash4()},310)
   }
   lastLens=now;
  }
  const old=d.times;d.times+=drag?(d.times<6?4:2):1;
  const part=d.part,drop=part&&d.times>=part.pops&&!lost.has(part.id);
  if(drop||[6,9,10].some(n=>old<n&&d.times>=n)){
   eject(d,drop?part:null);feedback.haptic('hardware');
   if(!reduced.matches&&root.animate&&d.times>=10&&!drag){
    root.animate([{translate:'0px 0px'},{translate:'-1.6px 1.8px'},{translate:'1.4px -1.5px'},{translate:'0px 0px'}],{duration:148,easing:'ease-out'})
   }
  }else if(depth(d)>0){
   for(let j=0;j<(drag?1:3);j++)debris('chip',a.x+Math.random()*12-6,a.y,6+Math.random()*11,d.x+Math.random()*32-16,d.y+Math.random()*28-14);
   if(depth(d)<6)spawn(Math.random()>.5?smd:blue,a.x,a.y)
  }
  if(d.times<6||drag){stopTween(d);d.level=min(10,d.times);repaint(d)}
  else if(old<10||drop){
   if(drop)repaint(d);
   tween(d,min(10,d.times),drop?145:105)
  }
  if(!mode&&d.times===4&&!hinted){
   hinted=true;
   if(!S.asleep&&!S.off&&!panel&&overlay.hidden)notify('Зажми рамку, чтобы сломать')
  }
  if(!drag&&permitted()&&[15,20,25].includes(d.times)){
   let star=glass.find(star=>star.origin===d);
   if(!star){
    star={origin:d,x:clamp(d.x,X+5,X+SW-5),y:clamp(d.y,Y+6,Y+SH-6),phase:d.phase,times:0,glass:true};
    glass.push(star)
   }
   star.times+=2;queueDraw(true)
  }
  if(depth(d)>0||drop)impact('snap');
  else if(!S.asleep&&!S.off)sound(d.times===6?'wake':'press');
  sheet.dataset.depth=String(dents.reduce((n,a)=>max(n,a.times),0));
  strike(d,a.x,a.y,drag)
 }
 // A stationary thumb can apply continuous pressure. Keep form controls,
 // normal app taps, swipes and the camera's single-tap flash independent.
 let repeatTimer=0,scene=0;
 function stopRepeat(){clearTimeout(repeatTimer);repeatTimer=0}
 function sustain(a){
  if(split||a.trial||(!mode&&(a.part?.lens||a.hit?.removing)))return;
  const pulse=()=>{
   if(held!==a||a.drag||split||repairing||!pressOn()||!permitted()||document.hidden)return;
   if(!mode)arm(true);
   a.repeated=true;
   compress(a.x,a.y,{pressure:.72});
   if(a.onGlass)hitGlass(a.x,a.y,false);
   else hammer(point(a.x,a.y,!!a.part?.lens));
   if(!split&&held===a)repeatTimer=setTimeout(pulse,112)
  };
  repeatTimer=setTimeout(pulse,mode?350:540)
 }
 // On iOS, releasing implicit capture on a descendant does not mean that
 // the finger was lifted. End each contact only once, on release/cancel.
 // A TouchEvent end backs up a missing pointerup in embedded browsers.
 function trackContact(e){
  if(!held||!held.touch)return;
  if(e.touches.length!==1){cancel();release();runTap=null;return}
  held.contact=e.touches[0].identifier;
  if(mode&&e.cancelable&&!e.target.closest('.hs4s-hardware'))e.preventDefault()
 }
 function endContact(e){
  const a=held;
  if(!a?.touch)return;
  for(const t of e.changedTouches){
   if(a.contact!=null?t.identifier!==a.contact:e.touches.length)continue;
   end({type:e.type==='touchend'?'pointerup':'pointercancel',pointerId:a.id,clientX:t.clientX,clientY:t.clientY});
   break
  }
 }
 function stopScene(){
  if(!scene)return;
  clearTimeout(scene);scene=0;delete root.dataset.replay;liftPalm()
 }
 function openSmash(replay=false){
  if(!permitted()||repairing)return;
  stopScene();load();smashSession=true;
  arm(true,replay&&!reduced.matches);
  if(!replay||reduced.matches)return;
  // Same real simulation and touch coordinates as the 16.7 s recording.
  // Never synthesize clicks. A real user can take over at any frame.
  root.dataset.replay='1';
  const actions=[];
  const after=(ms,fn)=>actions.push([ms,fn]);
  function taps(x,y,count,interval,delay,onGlass){
   for(let j=0;j<count;j++){
    after(j?interval-54:delay,()=>compress(x,y,{pressure:.5},false));
    after(54,()=>{liftPalm();if(!split){if(onGlass)hitGlass(x,y,false);else hammer(point(x,y))}})
   }
  }
  taps(306,85,12,126,510,false);
  taps(306,85,7,125,990,false);
  taps(167,336,4,162,390,true);
  taps(167,336,6,155,580,true);
  taps(167,336,9,142,800,true);
  taps(167,336,11,114,610,true);
  const drag=(x,y,u,v,ms)=>{
   const h={fromX:x,fromY:y,half:y>hingeY?1:0};
   for(let j=0;j<=8;j++)after(j?40:ms,()=>{
    if(!split)return;
    const b=root.getBoundingClientRect();
    if(!j){h.tx=b.left+x*b.width/W;h.ty=b.top+y*b.height/H;return}
    pull({clientX:h.tx+(u-x)*j*b.width/(8*W),clientY:h.ty+(v-y)*j*b.height/(8*H)},h)
   })
  };
  drag(219,237,207,150,1080);
  drag(155,247,252,278,930);
  after(1460,()=>{stopScene();repairPhone()});
  let i=0;
  function next(){
   if(i>=actions.length||!permitted()||document.hidden){stopScene();return}
   const [delay,step]=actions[i++];
   scene=setTimeout(()=>{
    if(!permitted()||document.hidden){stopScene();return}
    step();if(scene)next()
   },delay)
  }
  // A link may be opened in an inactive tab. Start only after the actual
  // case and board have decoded, and never restart after the user takes over.
  scene=-1;
  const ready=pic=>pic.decode?pic.decode().catch(()=>{}):Promise.resolve();
  function begin(){
   if(scene!==-1)return;
   if(document.hidden){document.addEventListener('visibilitychange',begin,{once:true});return}
   next()
  }
  Promise.all([ready(image),ready(board)]).then(begin)
 }

 function release(){previousTouch=null;liftPalm()}
 function start(e){
  stopScene();
  const touch=e.pointerType==='touch';
  if(touch){
   // A new primary pointer cannot belong to an older multi-touch gesture.
   if(e.isPrimary){if(held?.touch){cancel();release()}fingers.clear()}
   fingers.add(e.pointerId)
  }
  if(!e.isPrimary||fingers.size>1||held){cancel();release();runTap=null;return}
  if(e.button||!pressOn()||repairing)return;
  const el=e.target;
  if(el.closest('.hs4s-hardware')){runTap=null;return}
  const {x,y}=pos(e),onGlass=mode&&!split?hitsGlass(x,y):display.contains(el);
  const lensTap=lens.contains(el);
  const control=el.closest('input,textarea,select,[contenteditable=true]');
  if(control||S.route==='order'&&!lensTap||S.off||S.asleep||S.booting)return;
  if(!mode&&!onGlass&&!lensTap&&!permitted())return;
  if(onGlass){
   if(!permitted()&&!mode)return;
   if(!mode){
    // A rage gesture may begin on the status bar, never on a product,
    // a control, a swipe target in an app, a form field or an empty home cell.
    if(y>Y+22||!el.closest('.north'))return;
    held={trial:true,touch,x,y,id:e.pointerId,tx:e.clientX,ty:e.clientY,when:performance.now()};
    return
   }
  }else if(!lensTap&&el.closest('button,input,textarea,a,[role=button]'))return;
  if(!mode&&!lensTap&&(x<8||x>392||y<12||y>762||Math.hypot(x-200,y-699)<44))return;
  if(split){
   const r=root.getBoundingClientRect();
   held={x,y,touch,half:y>hingeY?1:0,id:e.pointerId,tx:e.clientX,ty:e.clientY,fromX:(e.clientX-r.left)*W/r.width,fromY:y};
   if(!touch)try{root.setPointerCapture(e.pointerId)}catch{}return
  }
  load();
  compress(x,y,e,!mode);
  const a=point(x,y,lensTap);if(a.part?.lens)clearTimeout(nextFlash);
  held={...a,touch,onGlass,id:e.pointerId,tx:e.clientX,ty:e.clientY,lastX:x,lastY:y};
  if(a.part||a.hit||mode){feedback.haptic('tap');root.querySelectorAll('.pressBed canvas').forEach(c=>c.remove())}
  if(onGlass||mode){e.stopImmediatePropagation();e.preventDefault();feedback.unlock()}
  if(!touch)try{root.setPointerCapture(e.pointerId)}catch{}
  // Outside smash mode a missing part can still be put back by holding its socket.
  if(!mode&&a.hit?.part&&lost.has(a.hit.part.id)&&!onGlass&&!split)repair=setTimeout(()=>{
   if(!held||held.drag)return;
   for(let j=glass.length-1;j>=0;j--)if(glass[j].origin===a.hit)glass.splice(j,1);
   restore(a.hit);cancel();arm(false);health();queueDraw(true);feedback.haptic('hardware');if(!S.off&&!S.asleep)sound('wake')
  },620);else sustain(held)
 }
 function move(e){
  const h=held;
  if(!h||h.id!==e.pointerId)return;
  if(split){pull(e,h);return}
  const r=root.getBoundingClientRect(),dx=(e.clientX-h.tx)*W/r.width,dy=(e.clientY-h.ty)*H/r.height;
  if(Math.hypot(dx,dy)<12&&!h.drag)return;
  clearTimeout(repair);stopRepeat();
  if(h.trial){runTap=null;cancel();return}
  if(split||!pressOn())return;
  const p=pos(e),x=clamp(p.x,12,388),y=clamp(p.y,15,756),now=performance.now();
  if(!h.drag){
   // A stray brush along the bezel must not steal the home or notification swipes.
   if(!mode&&(!permitted()||!hitsGlass(x,y)||Math.hypot(dx,dy)<34))return;
   h.drag=true;clearTimeout(nextFlash);
   if(permitted())arm(true);
   if(!h.onGlass){hammer(h,true);if(split)return}
   else hitGlass(h.x,h.y,true)
  }
  if(now-lastDraw<28)return;
  lastDraw=now;
  compress(x,y,e);punchRail(x,y,19,(x-h.lastX)*.53);
  if(Math.hypot(x-h.lastX,y-h.lastY)<25||now-lastKnock<48)return;
  lastKnock=now;h.lastX=x;h.lastY=y;
  if(hitsGlass(x,y)){if(mode)hitGlass(x,y,true)}
  else if(Math.hypot(x-200,y-699)>46)hammer(point(x,y),true)
 }
 function end(e){
  fingers.delete(e.pointerId);
  if(!held||e.pointerId!==held.id)return;
  const a=held;cancel();release();if(split&&a.drag)nudge?.();
  if(e.type!=='pointerup'||a.drag||a.repeated||Math.hypot(a.tx-e.clientX,a.ty-e.clientY)>14||!pressOn())return;
  if(a.trial){
   const now=performance.now();
   if(!permitted()||now-a.when>340){runTap=null;return}
   if(!runTap||now-runTap.t>395||dist(runTap,a.x,a.y)>34)runTap={n:0,x:a.x,y:a.y};
   runTap.n++;runTap.t=now;
   if(runTap.n>=5){runTap=null;arm(true);hitGlass(a.x,a.y,false)}
   return
  }
  if(split){finishBreak(a.x,a.y);return}
  if(a.onGlass){hitGlass(a.x,a.y,false);return}
  hammer(a)
 }
 root.addEventListener('pointerdown',start,true);
 root.addEventListener('click',e=>{
  if(mode&&display.contains(e.target)&&e.detail){e.preventDefault();e.stopImmediatePropagation()}
 },true);
 window.addEventListener('pointermove',move,{capture:true,passive:true});
 for(const type of ['pointerup','pointercancel'])window.addEventListener(type,end,true);
 root.addEventListener('lostpointercapture',e=>{
  if(held&&!held.touch&&e.target===root&&e.pointerId===held.id){cancel();release()}
 });
 root.addEventListener('touchstart',trackContact,{capture:true,passive:false});
 for(const type of ['touchend','touchcancel'])window.addEventListener(type,endContact,{capture:true,passive:true});
 const resetHold=()=>{if(scene>0)stopScene();fingers.clear();clearTimeout(nextFlash);clearTimeout(northTimer);cancel();runTap=null;release()};
 let baseWidth=root.clientWidth;
 window.addEventListener('resize',()=>{
  // The address bar can animate while the user is pressing the phone.
  if(Math.abs(baseWidth-root.clientWidth)>32){baseWidth=root.clientWidth;resetHold()}
  locate()
 });
 window.addEventListener('blur',resetHold);
 document.addEventListener('visibilitychange',()=>{resetHold();if(document.hidden){clearAir();clearFaults()}});
 function completeRepair(){
  restoreAll();repairing=false;
  if(!reduced.matches&&display.animate)display.animate([{opacity:.42},{opacity:1}],{duration:170,easing:'ease-out'});
  notify('Телефон как новый');feedback.haptic('hardware');sound('wake')
 }
 function repairPhone(){
  if(repairing)return;
  if(split&&closeStage&&!reduced.matches&&!document.hidden){clearAir();closeStage();return}
  if(!reduced.matches&&glass.length&&lensCover.animate){
   const f=lensCover.animate([{opacity:1},{opacity:0}],{duration:155});
   repairing=true;f.onfinish=f.oncancel=()=>{if(repairing)completeRepair()};return
  }
  completeRepair()
 }
 function leave(hold){
  stopScene();cancel();
  if(repairing)return true;
  if(hold&&(dents.length||glass.length||mode||split)){repairPhone();return true}
  if(split){repairPhone();return true}
  if(mode){arm(false);resetHold();notify('Зажми Home для ремонта');return true}
  return false
 }
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&(mode||split)){repairPhone();e.stopImmediatePropagation();e.preventDefault()}},true);
 root.addEventListener('hs4s:feedback',e=>{if(e.detail.pressed&&e.detail.key==='power'&&(mode||split))leave(false)});
 return {openSmash,restoreAll,leave,hasCamera:()=>!lost.has('camera'),overDent:()=>!!held&&(!!held.hit||!!held.part||held.trial||mode)}
}


function clayShell(){
 const bezel=root.querySelector('.caseSkin');
 for(const k of ['power','mute','up','down']){
  const part=document.createElement('span');part.setAttribute('aria-hidden','true');part.className='caseCap cap-'+k;bezel.after(part);
  const control=root.querySelector('[data-hs4s-key='+k+']');
  control.addEventListener('pointerdown',e=>{if(e.button===0)try{control.setPointerCapture(e.pointerId)}catch{}});
 }
 const bed=document.createElement('div');bed.className='pressBed';bed.setAttribute('aria-hidden','true');bezel.after(bed);
 let held;
 function mark(e){
  if(!pressOn()||sculpt.overDent())return;
  if(e.button!==0||!e.isPrimary||e.target.closest('.hs4s-display,button,input,a,.hs4s-hardware'))return;
  const r=root.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  if(x<.025||x>.975||y<.025||y>.983)return;
  if(y<.162&&y>.078&&x>.29&&x<.62)return;
  if(y>.855&&y<.951&&Math.abs(.5-x)<.105)return;
  const finger=document.createElement('canvas'),g=finger.getContext('2d');if(!g)return;
  finger.width=224;finger.height=268;const w=.183+Math.random()*.038;
  const tilt=(x<.5?-1:1)*(11+Math.random()*31);
  finger.style.cssText=`left:${(x-.043)*100/.914}%;top:${(y-.023)*100/.959}%;width:${w*100/.914}%;rotate:${tilt}deg;`;
  g.translate(112,134);g.scale(1,1.21);
  const shade=(dx,dy,r,c)=>{
   const d=g.createRadialGradient(dx,dy,0,dx,dy,r);for(const [u,color] of c)d.addColorStop(u,color);g.fillStyle=d;g.fillRect(-112,-112,224,224)
  };
  shade(-2,-6,109,[[0,'#00000012'],[.56,'#00000050'],[.73,'#000000b5'],[.91,'#00000024'],[1,'#0000']]);
  shade(4,8,103,[[0,'#0000'],[.59,'#0000'],[.79,'#fff6ed4b'],[.96,'#0000'],[1,'#0000']]);
  const seed=Math.random()*6.28,dir=x<.5?1:-1;g.lineCap='round';
  for(let n=0;n<19;n++){
   const radius=7+4.35*n;const path=new Path2D();
   for(let j=0;j<=126;j++){
    const t=j/126*5.94+.41*Math.sin(n*.18)+seed;
    const a=radius+.9*Math.sin(3*t+seed+n*.15)+.53*Math.cos(8*t+seed)+.25*Math.sin(t*23+seed);
    const u=a*Math.cos(t),v=a*Math.sin(t);
    const px=u+dir*(10-12*Math.cos(v*.035)+.21*v),py=v+5*Math.sin(.046*u+.6)+.0015*u*u;
    if(j===0)path.moveTo(px,py);else path.lineTo(px,py)
   }
   g.save();g.globalAlpha=Math.min(.99,(19-n)/6);
   g.strokeStyle='#00000099';g.lineWidth=1.84;g.stroke(path);
   g.translate(.47,1.3);g.strokeStyle='#fff5de58';g.lineWidth=.98;g.stroke(path);g.restore()
  }
  g.globalCompositeOperation='destination-in';shade(0,0,105,[[0,'#fff'],[.64,'#ffff'],[1,'#0000']]);
  while(bed.children.length>=5)bed.firstChild.remove();
  bed.append(finger);
  if(!reduced.matches)finger.animate([{scale:'.62 .72',opacity:0},{scale:'1.045 .97',opacity:1,offset:.62},{scale:'1',opacity:.93}],{duration:225,easing:'ease-out'});
  held={finger,id:e.pointerId};
  feedback.haptic('tap');
  try{root.setPointerCapture(e.pointerId)}catch{}
 }
 function ease(e){
  if(!held||e.pointerId!==held.id)return;
  const {finger}=held;held=null;
  finger.getAnimations().forEach(a=>a.cancel());
  const a=finger.animate(reduced.matches?[{opacity:.68},{opacity:0}]:[{opacity:.94,scale:'1'},{opacity:.65,scale:'.964',offset:.033},{opacity:.45,scale:'.95',offset:.38},{opacity:0,scale:'.92'}],{duration:8800,fill:'forwards'});
  a.finished.then(()=>finger.remove(),()=>finger.remove())
 }
 root.addEventListener('pointerdown',mark);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(type,ease);
 root.addEventListener('hs4s:feedback',e=>{
  const {key,pressed}=e.detail;
  if(key==='home'||!pressed)return;
  
  const cap=root.querySelector('.cap-'+key);if(!cap||reduced.matches)return;
  cap.getAnimations().forEach(a=>a.cancel());
  if(key==='power')cap.animate([{transform:'none'},{transform:'translateY(.91%) scale(1.015,.96)',offset:.42},{transform:'translateY(.71%) scale(1.01,.98)',offset:.76},{transform:'none'}],{duration:245});
  else if(key!=='mute')cap.animate([{transform:'none'},{transform:'translateX(1.22%) scale(.97,1.06)',offset:.45},{transform:'none'}],{duration:210})
 });
}
clayShell();

const cuts=['assets/14a6c3dcb422.webp','assets/5f966164c76d.webp'];
const campaign=(id)=>id==='gold'?3:0;
const capNames=['HSW','ПК','Москва','LAN'];
function modelTile(key){return `<span class="lookTile ${key}"><i></i></span>`}
function atmosphere(id){
 return `<span aria-hidden="true" class="air air${id}"><i></i><i></i><i></i>${id===3?Array.from({length:28},(_,n)=>`<u style="left:${(n*31.7)%100}%;width:${.45+(n%5)*.19}%;animation-delay:-${(n*2.3)%8}s;animation-duration:${5+n%6}s"></u>`).join(''):''}</span>`
}
function modelPhoto(id){
 return `<span class="printFrame campaign"><img alt="${id==='gold'?'На Красной площади':'Oracle и DJ Ashanti за компьютерами'}" draggable="false" src="${cuts[id==='gold'?0:1]}">${atmosphere(campaign(id))}</span>`
}
const measures=[[49,66],[51,68],[53,70],[55,72],[57,74]];
function sizeCard(id){
 return `<section class="gridSize" hidden role="dialog" aria-modal="true" aria-label="Размерная сетка"><header><b>Замеры футболки</b><button aria-label="Закрыть" data-hide-grid>${glyph('close')}</button></header>
 <div class="dims"><span>Размер</span><span>Ширина</span><span>Длина</span></div>
 ${sizes.map((s,i)=>`<button class="sizeRow" data-chart="${i}" aria-label="Выбрать ${s}"><span class="miniCap" style="--ii:${i}">${s}</span><b>${measures[i][0]} см</b><b>${measures[i][1]} см</b></button>`).join('')}
 <p>Примерные замеры. Ширина между подмышками, длина от плеча до низа.</p></section>`
}
// Pressable garment. A damped lattice of weighted nodes is anchored at the collar.
// Each spring carries the impact to its neighbours with a short delay.
function dressPhysics(view,look,id){
 const host=look.querySelector('.clayFit'),canvas=host.querySelector('canvas'),image=host.querySelector('img');
 const ctx=canvas.getContext('2d');if(!ctx||reduced.matches)return {push(){},release(){},stop(){}};
 const N=32,dy=Array(N).fill(0),v=dy.slice(),dx=dy.slice(),vx=dy.slice();
 const width=canvas.width,height=canvas.height;
 let frame=0,last=0,held=false,fx=.5,fy=.5;
 function paint(t){
  if(!view.isConnected||!image.naturalWidth||reduced.matches)return stop();
  let dt=last?Math.min(.045,(t-last)*.001):1/60;last=t;
  while(dt>.0001){
   const h=Math.min(.005,dt);dt-=h;
   for(let j=0;j<N;j++){
    const u=j/(N-1),near=Math.exp(-((u-fy)**2)*9),a=Math.max(0,j-1),b=Math.min(N-1,j+1);
    v[j]+=h*(1600*(dy[a]+dy[b]-2*dy[j])-225*dy[j]-15*v[j]+(held?13*near:0));
    vx[j]+=h*(1150*(dx[a]+dx[b]-2*dx[j])-190*dx[j]-13*vx[j]+(held?23*(fx-.5)*near:0))
   }
   for(let j=0;j<N;j++){dx[j]+=vx[j]*h;dy[j]+=v[j]*h}
  }
  ctx.clearRect(0,0,width,height);
  const sw=image.naturalWidth/2,sh=image.naturalHeight;
  for(let j=0;j<N-1;j++){
   const sy=j/(N-1),y=sy+dy[j],dh=1/(N-1)+dy[j+1]-dy[j],stretch=1+(1-dh*(N-1))*.36;
   const dw=width*Math.min(1.09,Math.max(.91,stretch));
   ctx.drawImage(image,id==='tee'?sw:0,sy*sh,sw,sh/(N-1),(width-dw)*.5+dx[j]*width,y*height,dw,Math.max(1,dh*height+1.1))
  }
  host.classList.add('bent');
  if(held||dy.some((n,i)=>Math.abs(n)+Math.abs(v[i])*.05+Math.abs(dx[i])>.0008))frame=requestAnimationFrame(paint);else stop()
 }
 function stop(){cancelAnimationFrame(frame);frame=0;last=0;held=false;host.classList.remove('bent');for(const a of [dy,v,dx,vx])a.fill(0)}
 return {push(x,y){if(!image.naturalWidth)return;const r=host.getBoundingClientRect();fx=(x-r.x)/r.width;fy=(y-r.y)/r.height;held=true;for(let i=0;i<N;i++)v[i]+=.65*Math.exp(-((i/N-fy)**2)*8);if(!frame)frame=requestAnimationFrame(paint)},release(){if(held&&frame)for(let i=0;i<N;i++)v[i]-=.38;held=false},stop}
}

/* Back swipe. Keep the notes outside the two views being exchanged. */
const cash=(()=>{
 const fan=document.createElement('div');
 fan.className='cash-fan';fan.hidden=true;fan.setAttribute('aria-hidden','true');
 const notes=Array.from({length:5},()=>{
  const img=new Image();img.alt='';img.draggable=false;img.decoding='async';
  img.src='assets/dc1c330bcc2d.webp';fan.append(img);return img
 });
 display.append(fan);
 const parts=[fan,...notes];
 let width=0,pull=0,raf=0,flight=[];
 function reset(){
  width=pull=0;cancelAnimationFrame(raf);raf=0;fan.hidden=true;
  for(const a of flight)a.cancel();
  flight=[]
 }
 // The wrist catches up quickly on a short flick, then tracks the drag.
 function pose(u){
  const k=1-Math.exp(-6*u);
  return {x:-.19+.43*k+.63*u,y:.84-.124*k,turn:-24+21*k,open:k,scale:.76+.22*k}
 }
 function transforms({x,y,turn,open,scale}){
  const row=[`translate3d(${x*100}%,${y*100}%,0)`];
  for(let i=-2;i<=2;i++){
   const angle=turn+i*(2+16.8*open);
   row.push(`translate3d(${i*5.2*open}%,${i*i*.85*open}%,0) rotate(${angle}deg) scale(${scale})`)
  }
  return row
 }
 function paint(){
  raf=0;
  const row=transforms(pose(pull));
  parts.forEach((part,i)=>part.style.transform=row[i]);
  fan.hidden=false
 }
 function drag(dx){
  if(reduced.matches)return;
  if(!width){
   reset();width=display.getBoundingClientRect().width;
   if(!width)return
  }
  pull=Math.max(0,Math.min(1,dx/width));
  if(!raf)raf=requestAnimationFrame(paint)
 }
 function release(start,t){
  const s=1-t,lift=Math.sin(Math.PI*t),snap=1-Math.pow(s,5);
  return {
   x:start.x*s*s+2*s*t*(.55+.57*start.x*start.x)+1.4*t*t,
   y:start.y*s+.68*t-.069*lift,
   turn:start.turn*(1-snap)-3*snap+33*t*t,
   open:start.open*(1-snap)+snap+.14*lift-.58*t*t*t,
   scale:start.scale*(1-snap)+snap+.08*lift-.14*t*t
  }
 }
 function finish(success){
  if(!width)return;
  if(reduced.matches||!fan.animate||(!success&&pull===0)){reset();return}
  cancelAnimationFrame(raf);paint();width=0;
  const start=pose(pull),duration=success?340-100*pull:165;
  // Sample once and let the compositor carry the gesture through navigation.
  const frames=parts.map(()=>[]),steps=success?20:10;
  for(let j=0;j<=steps;j++){
   const t=j/steps;
   const state=success?release(start,t):pose(pull*(1-t)**3);
   transforms(state).forEach((transform,i)=>frames[i].push({transform}))
  }
  const run=flight=parts.map((part,i)=>part.animate(frames[i],{duration,fill:'both'}));
  run[0].onfinish=()=>{if(run===flight)reset()}
 }
 for(const name of ['blur','pagehide','resize'])window.addEventListener(name,reset);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()});
 reduced.addEventListener?.('change',reset);
 return {drag,finish,reset}
})();

// One pressure field for every control. Only pixels change; hit boxes and gestures stay put.
const clayTouch=(()=>{
 let enabled=true,active=null,frame=0,field;
 const events={capture:true,passive:true};
 function makeField(){
  if(!window.SVGFEDisplacementMapElement)return null;
  const n=80,c=document.createElement('canvas');c.width=c.height=n;
  const g=c.getContext('2d');if(!g)return null;
  const map=g.createImageData(n,n),light=g.createImageData(n,n);
  for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++,k+=4){
   const y=(2*j+1)/n-1,x=(2*i+1)/n-1+.085*y;
   const w=Math.max(0,1-x*x-y*y)**3;
   // Pull the grain inward and down. Light catches the far edge of the shallow bowl.
   map.data[k]=128+255*x*w;
   map.data[k+1]=128+255*(y-.21)*w;
   map.data[k+3]=255;
   const l=(1.03*y+.44*x-.086)*w;
   light.data[k]=l>0?255:37;light.data[k+1]=l>0?241:16;light.data[k+2]=l>0?210:17;
   light.data[k+3]=255*Math.abs(l);
  }
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('aria-hidden','true');svg.setAttribute('width','0');svg.setAttribute('height','0');
  svg.style.cssText='position:absolute;pointer-events:none;overflow:hidden';
  svg.innerHTML=`<defs><filter id="hs-dent" color-interpolation-filters="sRGB" filterUnits="userSpaceOnUse" x="-14" y="-14">
   <feFlood flood-color="#808080" result="zero"/>
   <feImage preserveAspectRatio="none" result="stamp"/>
   <feComposite in="stamp" in2="zero" operator="over" result="offsets"/>
   <feDisplacementMap in="SourceGraphic" in2="offsets" xChannelSelector="R" yChannelSelector="G" scale="0" result="clay"/>
   <feImage preserveAspectRatio="none" result="glaze"/>
   <feComponentTransfer in="glaze"><feFuncA type="linear" slope="0"/></feComponentTransfer>
   <feComposite in2="clay" operator="atop"/>
  </filter></defs>`;
  const filter=svg.querySelector('filter'),images=svg.querySelectorAll('feImage');
  const warp=svg.querySelector('feDisplacementMap'),shine=svg.querySelector('feFuncA');
  images.forEach((image,i)=>{
   g.putImageData(i?light:map,0,0);
   image.setAttribute('href',c.toDataURL());
  });
  root.after(svg);
  return {filter,images,warp,shine,blend:filter.lastElementChild};
 }
 function clear(){
  if(frame)cancelAnimationFrame(frame);frame=0;
  if(!active)return;
  const {el}=active;
  if(el.classList.contains('is-ghost'))el.closest('.hs-home')?.querySelector('.home-float.clay-contact')?.classList.remove('clay-contact');
  el.classList.remove('clay-contact');active=null;
 }
 function queue(){if(!frame)frame=requestAnimationFrame(draw)}
 function draw(now){
  frame=0;const p=active;
  if(!p||!p.el.isConnected||p.el.closest('[inert],.is-ghost,[hidden]'))return clear();
  const t=Math.max(0,now-p.start)/1000;
  let depth=1-.69*Math.exp(-32*t)*Math.cos(22*t);
  if(p.up&&now>=p.up){
   const u=(now-p.up)/1000;
   if(u>=.225)return clear();
   depth*=Math.exp(-18*u)*(Math.cos(24*u)+.75*Math.sin(24*u));
  }
  if(p.moved){
   const x=Math.min(p.w-3,Math.max(3,p.x-p.left)),y=Math.min(p.h-3,Math.max(3,p.y-p.top));
   for(const image of field.images){
    image.setAttribute('x',x-p.r);image.setAttribute('y',y-p.r);
   }
   p.moved=false;
  }
  field.warp.setAttribute('scale',(p.force*p.r*depth).toFixed(2));
  field.shine.setAttribute('slope',Math.max(0,depth).toFixed(3));
  if(t<.145||p.up)queue();
 }
 function down(e,key){
  if(!enabled||reduced.matches||document.hidden||S.off||S.asleep||S.booting)return;
  clear();
  const el=e.target.closest('button,a,input,[role="button"],[role="switch"],[role="slider"]');
  if(!el||!root.contains(el)||el.closest('[data-no-clay],[data-hs4s-key],.measure,[data-size],.home-float,.is-editing,[inert],[disabled],[aria-disabled=true]'))return;
  if(key&&el.matches('input:not([type=button],[type=checkbox],[type=submit])'))return;
  if(field===undefined)init();
  if(!field)return;
  const face=el.querySelector(':scope > .tile')||el;
  const {left,top,width:w,height:h}=face.getBoundingClientRect();
  if(Math.min(w,h)<6||w*h>85000)return;
  const x=key?left+w/2:e.clientX,y=key?top+h/2:e.clientY;
  const r=Math.min(45,Math.max(16,Math.min(w,h)*.79));
  field.filter.setAttribute('width',w+28);field.filter.setAttribute('height',h+28);
  for(const image of field.images){
   image.setAttribute('width',2*r);image.setAttribute('height',2*r);
  }
  const row=el.matches('.setting-row,.contact-row,.row,[role=switch]');
  field.blend.setAttribute('operator',row?'over':'atop');
  const crop=field.shine.parentNode,pad=row?0:14;
  crop.setAttribute('x',-pad);crop.setAttribute('y',-pad);
  crop.setAttribute('width',w+pad*2);crop.setAttribute('height',h+pad*2);
  const force=(row||el.matches('input')) ? .275 : homeGoods(el.dataset.app)?.50:.43;
  active={el,force,id:key||e.pointerId,start:performance.now(),x,y,x0:x,y0:y,left,top,w,h,r,moved:true};
  el.classList.add('clay-contact');draw(active.start);
 }
 function up(id){
  const p=active;if(!p||p.id!==id||p.up)return;
  p.up=Math.max(performance.now(),p.start+58);queue();
 }
 root.addEventListener('pointerdown',e=>{
  if(e.isPrimary===false)return clear();
  if(e.button===0)down(e);
 },events);
 window.addEventListener('pointermove',e=>{
  const p=active;if(!p||p.id!==e.pointerId||p.up)return;
  if(Math.hypot(e.clientX-p.x0,e.clientY-p.y0)>9)return clear();
  p.x=e.clientX;p.y=e.clientY;p.moved=true;queue();
 },events);
 window.addEventListener('pointerup',e=>up(e.pointerId),events);
 for(const type of ['pointercancel','lostpointercapture'])window.addEventListener(type,e=>{
  if(active?.id===e.pointerId&&!active.up)clear();
 },events);
 root.addEventListener('keydown',e=>{
  if(!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&(e.key===' '||e.key==='Enter'))down(e,e.key);
 },events);
 window.addEventListener('keyup',e=>up(e.key),events);
 root.addEventListener('focusout',()=>{if(typeof active?.id==='string')clear()},events);
 for(const type of ['blur','pagehide','resize'])window.addEventListener(type,clear);
 document.addEventListener('visibilitychange',clear);reduced.addEventListener?.('change',clear);
 function init(){try{field=makeField()}catch{field=null}}
 if(!reduced.matches)init();
 return {setEnabled(value){enabled=!!value;if(!enabled)clear()}};
})();

const material={"f16":"assets/d957ed590294.webp","f17":"assets/75ccdca7fa4a.webp","f19":"assets/332ae991b24f.webp","f20":"assets/9a6d55bc6e7f.webp","f21":"assets/ee84c20a259e.webp","f25":"assets/b68ba63ef60c.webp","f31":"assets/cfe6baf67996.webp","f38":"assets/542e62a451c1.webp","f40":"assets/9ee98cd81930.webp","f41":"assets/905eb7afa424.webp","f42":"assets/3c6e368181dc.webp","f44":"assets/425324cae8d8.webp","f45":"assets/dd4683ad4cfa.webp","f46":"assets/155931527023.webp","f47":"assets/3a3b7aabfe83.webp","f54":"assets/107b8f4fa5f1.webp","f83":"assets/b1c4fca4f088.webp","f84":"assets/3f427bdc79c3.webp","f85":"assets/98c23080adff.webp","fG01":"assets/1633eaa798d3.webp","fG02":"assets/4f0c111cb0ae.webp","fcover":"assets/4496465b3ac9.webp","frun":"assets/e0338a442f5f.webp","s16":"assets/1a57ca0abbbe.webp","s17":"assets/34af8f71f7fd.webp","s19":"assets/01c31489c51c.webp","s20":"assets/62cb33459872.webp","s21":"assets/d177beed0243.webp","s25":"assets/934bbb185c67.webp","s31":"assets/e3da56acbcbc.webp","s38":"assets/61a7a8485bcf.webp","s40":"assets/bdb7fc7e5b56.webp","s41":"assets/db50f8b1b541.webp","s42":"assets/e9976ef74efc.webp","s44":"assets/97d53f03a783.webp","s45":"assets/7b085931dd51.webp","s46":"assets/f25e5e803959.webp","s47":"assets/9e86cb748305.webp","s54":"assets/b9dae74e533b.webp","s83":"assets/3bd27e16d385.webp","s84":"assets/ffead4bd5b2b.webp","s85":"assets/2a0ed06c1f69.webp","scover":"assets/257c410f9122.webp","srun":"assets/93bc6f310847.webp"};
const molds=[
 ['46','Грилзы'],['run','Побежал'],['cover','TRANJIRIO LUCIO'],['21','Алло!'],['16','ROCK'],['31','Stay High'],['45','Сотка'],['85','Пятак'],['40','Рэп'],['47','Заряд'],['44','Огонь'],['19','Пианино'],['42','Сон'],['17','Сумка'],['20','Маски'],['25','Поцелуй'],['83','Жвачка'],['84','Пять!'],['41','Передумал'],['38','70 стаканов']
];
const sticker=(id,play=false,alt='')=>`<img draggable="false" alt="${alt}" src="${material[(play&&!reduced.matches?'s':'f')+id]}">`;
const miniPaths={
 tel:'M4 3c-2 2-1 6 2 10s8 8 12 8c2 0 4-4 3-5l-4-3c-2-1-2 2-4 1l-4-4c-1-2 2-2 1-4L7 2c-1-1-2 0-3 1Z',
 messages:'M2 11C2 4 9 2 14 3s9 5 8 10-7 8-13 6l-6 2 2-4c-2-1-3-4-3-6Z',
 undo:'M9 5 2 12l7 7h12V5ZM12 9l6 6m0-6-6 6',
 back:'m15 4-8 8 8 8',next:'m9 4 8 8-8 8',refresh:'M20 6v6h-6M20 12a8 8 0 1 0-2 6',
 heart:'M12 21C9 18 2 14 2 8.3 2 2.4 9 1.5 12 6c3-4.5 10-3.6 10 2.3C22 14 15 18 12 21Z',
 close:'M6 6l12 12M6 18 18 6',grid:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',dots:'M5 12h.2M12 12h.2M19 12h.2',
 play:'M6 4q0-2 2-1l13 8q2 1 0 2L8 21q-2 1-2-1Z',pause:'M5 4h5v16H5Zm9 0h5v16h-5Z',skip:'M2 5v14l9-7Zm10 0v14l10-7Z',
 add:'M12 4v16M4 12h16',file:'M5 3h10l4 4v14H5Z M9 15h6m-3-3v6',share:'M5 19 19 5M6 5h13v13'
};
function moldIcon(k,solid=false){return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="${solid?'currentColor':'none'}" stroke="currentColor" stroke-width="${solid?1:2.6}" stroke-linecap="round" stroke-linejoin="round"><path d="${miniPaths[k]}"/></svg>`}
function extraIcon(k){return `<span class="extraTile ${k}">${k==='pack'?sticker('46'):k==='calls'?moldIcon('tel',true):moldIcon('messages',true)+'<i>•••</i>'}</span>`}
const stampApp=n=>`<span class="badgeApp badge-${n}" aria-hidden="true"></span>`;
const extraViews={piano:pianoPage,chatgpt:gptScreen,soundcloud:cloudPage,store:storePage,calls:callsUI,pack:packUI,chats:chatUI},extraBinds={piano:bindPiano,chatgpt:bindGPT,soundcloud:bindCloud,store:bindStore,calls:bindCalls,pack:bindPack,chats:bindChats,settings:bindSettings};
const crew=[
 {name:'HighSwag',face:'83',open:'Бро, а ты куда мой телефон дел?',paths:[
 ['Он у меня в телефоне','Тогда не жми Home шесть раз подряд. Я пружину только поменял.','41','Что за пружина?','Поздно. Нашёл её под диваном.','46'],
 ['Он на пианино','Я на нём вчера 12 треков записал.','19','На телефоне?','На одной чёрной клавише.','run'],
 ['В кармане','Тогда кто сейчас мне пишет?','83','Твой другой карман','Дай ему трубку.','21']]},
 {name:'DJ ASHANTI',face:'G02',open:'Бро, срочно ведро воды',paths:[
 ['Лава опять?','Да, зато теперь в компах пол с подогревом.','44','А вещи?','Тишка огнеупорная. Почти.','42'],
 ['Есть 70 стаканов','Неси. И лёд.','38','Куда?','Налево от спавна. Где дым.','44']]},
 {name:'Oracle',face:'G01',open:'Я уже знаю, что ты ответишь.',paths:[
 ['Тогда зачем спросил?','Я даже ещё не спросил.','46','Я тоже оракл','В лобби два Оракла. Кто будет ставить варды?','20'],
 ['Скинь пятак','Знал.','85','А ещё?','Вот это уже не предвидел.','45']]}
];
let chatIndex=-1,sendDraft='',packIndex=0,lastDial='';
const chatLogs=crew.map(()=>({entries:[],path:-1,step:0}));
function chatUI(){return status(true)+nav('Чаты')+'<section class="fun chatBox"></section>'}
function bindChats(v){
 const box=v.querySelector('.chatBox'),head=v.querySelector('.nav');let timer,typing=false;
 function draw(){
  head.querySelector('h2').textContent=chatIndex<0?'Чаты':crew[chatIndex].name;
  head.firstElementChild.innerHTML=chatIndex<0?'':`<button data-threads aria-label="Все чаты">${moldIcon('back')}</button>`;
  head.lastElementChild.innerHTML=chatIndex<0?'':`<button data-reset aria-label="Начать заново">${moldIcon('refresh')}</button>`;
  if(chatIndex<0){
   box.innerHTML=`<div class="inbox">${crew.map((c,i)=>`<button class="thread cream" data-who="${i}">${sticker(c.face)}<span><b>${c.name}</b><small>${chatLogs[i].entries.at(-1)?.line||c.open}</small></span>${moldIcon('next')}</button>`).join('')}</div>
    ${sendDraft?`<div class="attach">${sticker(sendDraft,true)}<strong>Кому отправить?</strong><button data-cancel aria-label="Отменить">${moldIcon('close')}</button></div>`:'<div class="footnote">Шуточные диалоги внутри 4S</div>'}`;
   return
  }
  const who=crew[chatIndex],log=chatLogs[chatIndex],choices=log.step===0?who.paths.map(a=>a[0]):log.step===1?[who.paths[log.path][3]]:['Ещё раз'];
  box.innerHTML=`<div class="body texts" aria-live="polite"><div class="bubble">${who.open}</div>${log.entries.map(({line,pic,mine},i)=>`<div class="bubble ${mine?'mine':''} ${pic?'hasPic':''}">${line||''}${pic?sticker(pic,i===log.entries.length-1):''}</div>`).join('')}${typing?'<div class="bubble typing">•••</div>':''}</div>
   <div class="replies">${choices.map((a,i)=>`<button ${typing?'disabled':''} class="cream" data-say="${i}">${a}</button>`).join('')}<button class="replySticker" aria-label="Выбрать стикер" data-more>${sticker('46')}</button></div>`;
  const list=box.querySelector('.texts');list.scrollTop=list.scrollHeight
 }
 function respond(log,reply,pic){
  typing=true;draw();
  timer=setTimeout(()=>{if(!v.isConnected||v.inert&&currentView!==v)return;log.entries.push({line:reply,pic});typing=false;draw();if(!document.hidden&&!S.asleep&&!v.inert)feedback.haptic('tap')},reduced.matches?0:560)
 }
 function threads(){clearTimeout(timer);typing=false;chatIndex=-1;draw()}
 v._dismiss=()=>{if(chatIndex>=0){threads();return true}if(sendDraft){sendDraft='';draw();return true}return false};
 v._stopFX=()=>{clearTimeout(timer);typing=false;chatIndex=-1;sendDraft=''};
 v.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if('threads' in d)return threads();
  if('cancel' in d){sendDraft='';draw();return}
  if(d.who!=null){chatIndex=+d.who;if(!sendDraft){draw();return}let log=chatLogs[chatIndex];log.entries.push({mine:true,pic:sendDraft});sendDraft='';return respond(log,['Я это на обложку поставлю.','В чат сервера закинул.','Я этот стикер ещё вчера увидел. Завтра.'][chatIndex],['16','44','46'][chatIndex])}
  if(chatIndex<0)return;const log=chatLogs[chatIndex];
  if('more' in d){transition('pack','push');return}
  if('reset' in d||d.say!=null&&log.step===2){clearTimeout(timer);typing=false;chatLogs[chatIndex]={entries:[],path:-1,step:0};draw();return}
  if(d.say==null||typing)return;
  if(!log.step)log.path=+d.say;let path=crew[chatIndex].paths[log.path],off=log.step++*3;
  log.entries.push({mine:true,line:path[off]});respond(log,path[off+1],path[off+2])
 });draw()
}
const codes={
 '21':['Алло!','Ты звонишь с айфона на айфон внутри айфона.','21'],
 '100':['Сто из ста','Автоматически зачислено 100 очков свэга.','45'],
 '5000':['Абонент богат','Пятак уже выехал. Встречай на первом повороте.','85'],
 '404':['Оператор','Абонент найден. Но он передумал.','41'],
 '4':['Сервис 4S','Пружины в наличии. Проверить можно шестью нажатиями Home.','run'],
 '70':['Бар','Ваш заказ готов. Пришлите 35 человек.','38'],
 '0':['Техподдержка','Время ожидания — один сон.','42']
};
function callsUI(){return status(true)+nav('Алло')+`<div class="fun dialBox">
 <div class="dialDisplay"><output aria-live="polite"></output><button aria-label="Стереть цифру" data-del>${moldIcon('undo')}</button></div>
 <div class="speed">${['21','100','5000','404'].map(n=>`<button class="honey" data-speed="${n}">${n}</button>`).join('')}</div>
 <div class="dialKeys">${'123456789*0#'.split('').map(s=>`<button data-digit="${s}" class="cream">${s}</button>`).join('')}</div>
 <button class="receiver" aria-label="Позвонить внутри 4S" data-ring>${moldIcon('tel',true)}</button></div>
 <div class="fun calling" hidden></div>`}
function bindCalls(v){
 let dial='',timer;const call=v.querySelector('.calling'),pad=v.querySelector('.dialBox'),out=pad.querySelector('output');
 const draw=()=>{out.textContent=dial||'Набери номер';out.classList.toggle('empty',!dial);pad.querySelector('[data-del]').hidden=!dial};
 const end=()=>{clearTimeout(timer);call.hidden=true;pad.hidden=false;call.replaceChildren();dial='';draw()};
 function ring(){
  if(!dial){dial=lastDial||'21';draw();return}
  lastDial=dial;const [title,joke,s]=codes[dial]||['Не туда','Попробуй 4, 70 или 0. Только тсс.','47'];
  pad.hidden=true;call.hidden=false;
  call.innerHTML=`<h3>${title}</h3><div class="ringArt">${sticker(s,true)}</div><p aria-live="polite">Вызов…</p><button class="receiver hang" data-end aria-label="Завершить">${moldIcon('tel',true)}</button>`;
  timer=setTimeout(()=>{call.querySelector('p').textContent=joke;if(!v.inert&&!S.asleep&&!document.hidden)feedback.haptic('tap')},reduced.matches?0:680)
 }
 function key(d){if(!call.hidden)return;if(d==='del')dial=dial.slice(0,-1);else if(d==='call'){ring();return}else if(dial.length<9)dial+=d;draw()}
 v.onclick=e=>{const b=e.target.closest('button');if(!b)return;let d=b.dataset;if('end' in d)end();else if('speed' in d){dial=d.speed;draw();ring()}else if('ring' in d)key('call');else if('del'in d)key('del');else if(d.digit)key(d.digit)};
 const keyboard=e=>{if(currentView!==v||v.inert||S.asleep||!call.hidden||panel)return;if(/^[0-9*#]$/.test(e.key))key(e.key);if(e.key==='Backspace')key('del');if(e.key==='Enter'&&!e.target.closest('button'))key('call')};
 document.addEventListener('keydown',keyboard);v._stopFX=()=>{clearTimeout(timer);document.removeEventListener('keydown',keyboard)};v._dismiss=()=>{if(call.hidden)return false;end();return true};draw()
}
function packUI(){
 return status(true)+nav('Стикеры')+`<section class="fun packBox"><button class="bigStamp" data-fine aria-label="Следующий стикер"></button>
 <div class="packCaption"><button data-cycle="-1" aria-label="Предыдущий">${moldIcon('back')}</button><b aria-live="polite"></b><button data-cycle="1" aria-label="Следующий">${moldIcon('next')}</button></div>
 <div class="body stamps">${molds.map(([id,n],i)=>`<button data-stamp="${i}" aria-label="${n}">${sticker(id)}</button>`).join('')}</div>
 <footer><button class="honey" data-send>В чаты</button><a class="cream" href="https://t.me/addstickers/tranjiriolucio" target="_blank" rel="noopener noreferrer">Telegram ${moldIcon('share')}</a></footer></section>`
}
function bindPack(v){
 const big=v.querySelector('.bigStamp'),row=v.querySelector('.stamps');
 const draw=(d=0)=>{
  packIndex=(packIndex+d+molds.length)%molds.length;let [id,n]=molds[packIndex];
  big.innerHTML=sticker(id,true,n);v.querySelector('.packCaption b').textContent=n;
  Array.from(row.children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===packIndex)));
  let current=row.children[packIndex];if(current.offsetTop<row.scrollTop||current.offsetTop+current.offsetHeight>row.scrollTop+row.clientHeight)row.scrollTop=current.offsetTop;
  if(!reduced.matches&&d)big.firstElementChild.animate([{transform:'translateX('+Math.sign(d)*10+'%) rotate(5deg) scale(.8)',opacity:.3},{transform:'none',opacity:1}],{duration:245,easing:'ease-out'})
 };
 let x=0,skip=false;big.onpointerdown=e=>{x=e.clientX;skip=false;big.setPointerCapture(e.pointerId)};
 big.onpointerup=e=>{if(Math.abs(e.clientX-x)>22){skip=true;draw(x>e.clientX?1:-1)}};
 v.onclick=e=>{const b=e.target.closest('button');if(!b)return;let d=b.dataset;
 if(d.cycle)draw(+d.cycle);else if(d.stamp!=null)draw(+d.stamp-packIndex);
 else if(b===big){if(!skip)draw(1);skip=false}
 else if('send'in d){sendDraft=molds[packIndex][0];transition('chats','push')}};
 v.onkeydown=e=>{if(e.key==='ArrowRight')draw(1);if(e.key==='ArrowLeft')draw(-1)};draw()
}

const wallKeys={lucio:'Lucio',blue:'Кобальт',red:'Вишня',drops:'Москва',artist:'Пианино',midnight:'Полночь'};
let smashSession=false;
const pressOn=()=>smashSession||pref.get('touchClay','true')==='true';
clayTouch.setEnabled(pressOn());
const sculpt=sculptCase();
function prefsUI(){
 const toggle=(id,title,num,on)=>`<button class="toggleRow" role="switch" aria-checked="${on}" data-action="${id}">${sticker(num)}<b>${title}</b><span class="switch" aria-hidden="true"></span></button>`;
 const range=(id,title,glyphId,val,max)=>`<label class="meterRow">${glyph(glyphId)}<input aria-label="${title}" type="range" min="0" max="${max}" value="${val}" data-setting="${id}" data-no-clay style="--pct:${100*val/max}%"><output>${Math.round(100*val/max)}%</output></label>`;
 return status(true)+nav('Настройки')+`<div class="body prefs">
 <div class="prefHead"><strong>Обои</strong><small>${wallKeys[wallpaper]}</small></div>
 <div class="swatches">${Object.entries(wallKeys).map(([k,n])=>`<button data-wall="${k}" aria-label="${n}" aria-pressed="${wallpaper===k}"><span>${wallpaper===k?'✓':''}</span></button>`).join('')}</div>
 <div class="rackPrefs">${toggle('pressure','Нажатия','84',pressOn())}${toggle('sounds','Звуки кнопок','40',root.dataset.sounds==='true')}${toggle('haptics','Вибрация','21',root.dataset.haptics==='true')}</div>
 <div class="rackPrefs levels">${range('bright','Яркость','sun',Number(pref.get('bright4',100)),100)}${range('vol','Громкость','volume',S.volume,16)}</div>
 <button class="cream rerun" data-guide>${sticker('run')}Знакомство с 4S${moldIcon('next')}</button>
 <button class="cream rerun" data-smash>Разломать 4S${moldIcon('next')}</button>
 <button class="cream rerun" data-smooth>Разгладить корпус${moldIcon("next")}</button>
 <button class="sample" data-action="test-sound">Проверить звук</button>
 </div>`
}
function refreshWall(){
 const box=currentView.querySelector('.prefs');if(!box)return;
 box.querySelector('.prefHead small').textContent=wallKeys[wallpaper];
 box.querySelectorAll('[data-wall]').forEach(x=>{x.querySelector('span').textContent=x.dataset.wall===wallpaper?'✓':'';x.setAttribute('aria-pressed',String(x.dataset.wall===wallpaper))})
}
function syncLevels(){
 speaker.volume=S.volume/16;
 root.querySelectorAll('[data-setting]').forEach(r=>{const val=r.dataset.setting==='vol'?S.volume:Number(pref.get('bright4',100));r.value=val;r.style.setProperty('--pct',(100*val/r.max)+'%');r.nextElementSibling.textContent=Math.round(100*val/r.max)+'%'})
}
function bindSettings(v){
 v.querySelector('[data-smash]').onclick=()=>{transition('home','home');sculpt.openSmash()};
 v.querySelector('[data-smooth]').onclick=()=>{sculpt.restoreAll();notify('Корпус как новый')};
 const soft=v.querySelector('[data-action=pressure]');
 soft.onclick=()=>{const on=!pressOn();pref.set('touchClay',on);clayTouch.setEnabled(on);if(!on)sculpt.restoreAll();soft.setAttribute('aria-checked',String(on))};
 v.oninput=e=>{
  const r=e.target;if(!r.dataset.setting)return;
  if(r.dataset.setting==='vol'){S.volume=Number(r.value);root.dataset.volume=String(S.volume);pref.set('volume',S.volume)}
  else{pref.set('bright4',r.value);syncRadio()}
  syncLevels()
 };
 v.onchange=e=>{if(e.target.dataset.setting==='vol')sound()}
}

let storeFrom='home';
function cloudPage(){return status(true)+`<section class="cloudApp" data-parent="home"><h2 tabindex="-1">SoundCloud</h2>
 <div class="cloudSad">${stampApp(2)}</div><h3>Нет VPN</h3><p>Для SoundCloud нужен VPN.<br>На этом 4S его нет.</p>
 <button data-market>${stampApp(1)}Найти в App Store</button></section>`}
function bindCloud(v){
 v.querySelector('[data-market]').onclick=()=>{storeFrom='soundcloud';transition('store','push')}
}
function storePage(){
 const source=S.route==='store'&&storeFrom==='soundcloud'?'soundcloud':'home';
 return status(true)+`<section class="storeApp" data-parent="${source}"><header>${stampApp(1)}<h2 tabindex="-1">App Store</h2></header>
 <div class="appResults"><div class="cloudAd">${stampApp(3)}<b>VPN на 4S</b><small>Безлимитные попытки входа</small></div>
 <div class="offer">${stampApp(3)}<span>Stay High VPN<small>Тоннель до студии</small></span><button data-get>Загрузить</button></div>
 <div class="offer">${stampApp(0)}<span>SoundCloud<small>Музыка</small></span><button data-run>Открыть</button></div></div>
 <section class="cloudId" role="dialog" aria-label="Шуточный iCloud" hidden><button data-cancel aria-label="Закрыть">${moldIcon('close')}</button>${stampApp(2)}<h3>Вход в iCloud</h3><b>piano404@icloud.com</b>
 <div class="keyPits" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
 <p role="status">Пароль из четырёх стикеров</p><div class="keyCaps">${[['16','Шапка'],['45','Сотка'],['40','Микрофон'],['19','Пианино'],['85','Купюра'],['46','Грилзы']].map(([id,label])=>`<button data-code-stamp="${id}" aria-label="${label}">${sticker(id)}</button>`).join('')}</div>
 <button data-forgot>Забыли пароль?</button></section></section>`
}
function bindStore(v){
 const q=x=>v.querySelector(x),d=q('.cloudId'),pits=[...q('.keyPits').children],msg=q('.cloudId p'),list=q('.appResults');
 let filled=0,attempt=0,timer,lock=false,forgot=0;
 const comments=['Неверно. Антон тоже так пробовал.','Мимо. Один из них точно синий.','Пароль сменили на репетиции.','Неверно. Спроси у oracle.','Опять мимо. Ещё дубль?','Пароль съела пружина Home.'];
 const hint=['Подсказка на обороте 4S.','Перевернул? Там тоже экран.','Антон записал его в iCloud.'];
 function clear(){clearTimeout(timer);lock=false;filled=0;for(const pit of pits)pit.replaceChildren()}
 function close(){if(d.hidden)return false;clear();d.hidden=true;list.inert=false;q('[data-get]').focus({preventScroll:true});return true}
 v._dismiss=close;v._stopFX=()=>{clearTimeout(timer);storeFrom='home'};
 q('[data-run]').onclick=()=>transition('soundcloud','push');
 q('[data-get]').onclick=()=>{
  list.inert=true;d.hidden=false;msg.textContent='Пароль из четырёх стикеров';
  q('[data-cancel]').focus({preventScroll:true});
  if(!reduced.matches)d.animate([{opacity:.4,transform:'translateY(25%) scale(.91,1.08)'},{opacity:1,transform:'none'}],{duration:270,easing:'cubic-bezier(.15,.83,.3,1.1)'})
 };
 q('[data-cancel]').onclick=close;
 q('[data-forgot]').onclick=()=>{if(!lock)msg.textContent=hint[forgot++%hint.length]};
 d.addEventListener('click',e=>{
  const k=e.target.closest('[data-code-stamp]');if(!k||lock)return;
  if(!filled)msg.textContent='Пароль из четырёх стикеров';
  const slot=pits[filled++];slot.innerHTML=sticker(k.dataset.codeStamp);
  if(!reduced.matches)slot.firstChild.animate([{transform:'scale(1.38,.67)'},{transform:'scale(.93,1.07)'},{transform:'none'}],{duration:208});
  if(filled===4){
   lock=true;timer=setTimeout(()=>{
    msg.textContent=comments[attempt++%comments.length];feedback.haptic('tap');
    if(!reduced.matches)q('.keyPits').animate([0,-3,3,-2,2,0].map(x=>({transform:'translateX('+x+'%)'})),{duration:285});
    timer=setTimeout(clear,reduced.matches?90:410)
   },145)
  }
 })
}

const members=[{"name": "HighSwag", "tag": "highswxg", "count": "1 733", "short": "HighSwag", "avatar": "assets/0b183732d2cc.jpg", "photos": [0, 1, 2, 3, 22, 23], "song": "TRANJIRIO LUCIO"}, {"name": "oracle", "tag": "tyomniytranjira", "count": "362", "short": "oracle", "avatar": "assets/e050573ef4c0.webp", "photos": [8, 9, 10], "song": "BOISYA NOCHI"}, {"name": "DJ ASHANTI", "tag": "didjeyashanti", "count": "1 048", "short": "ASHANTI", "avatar": "assets/544c621ca541.webp", "photos": [7, 23], "song": "TAINAYA KOMNATA, VO SNE"}, {"name": "Baby Cute", "tag": "babycutenew", "count": "123 185", "short": "Baby Cute", "avatar": "assets/84fb54d88b94.webp", "photos": [6, 4, 5, 1], "song": "ALOALOALO!!"}, {"name": "Kinderlil", "tag": "kinder_lil", "count": "7 096", "short": "Kinderlil", "avatar": "assets/6acd4664b7fe.webp", "photos": [12, 13, 14], "song": "TRUSY"}, {"name": "The Narcissus", "tag": "thenarcissus1", "count": "3 677", "short": "Narcissus", "avatar": "assets/55d93ed209af.webp", "photos": [20, 21], "song": "TRUSY"}, {"name": "SLOHKU", "tag": "slohku", "count": "2 932", "short": "SLOHKU", "avatar": "assets/48ce9e70dbc4.webp", "photos": [16, 17, 18], "song": "BRATAN"}, {"name": "wysa", "tag": "wysawysawysa", "count": "1 447", "short": "wysa", "avatar": "assets/0aeec18dca03.webp", "photos": [19, 15], "song": "PEREDUMAL"}, {"name": "скэрл", "tag": "lungscanceronline", "count": "644", "short": "скэрл", "avatar": "assets/9339a7522910.webp", "photos": [11], "song": "PEREDUMAL"}];
const publications=[{"src": "assets/9fde66773209.webp", "url": "https://www.instagram.com/highswxg/p/DgyFnbio2xw/", "artist": 0}, {"src": "assets/a14c62f3f3cd.webp", "url": "https://www.instagram.com/highswxg/reel/DgxzHHDIt6v/", "artist": 0}, {"src": "assets/57225e711e87.webp", "url": "https://www.instagram.com/highswxg/reel/DgvVw6jIAhg/", "artist": 0}, {"src": "assets/35c7f348de9d.webp", "url": "https://www.instagram.com/highswxg/reel/Dgh0iSRNdJk/", "artist": 0}, {"src": "assets/f8e225ca6b4b.webp", "url": "https://www.instagram.com/babycutenew/p/DZ48fKLCA2T/", "artist": 3}, {"src": "assets/b85399352d94.webp", "url": "https://www.instagram.com/babycutenew/p/DVnzrGfCMS9/", "artist": 3}, {"src": "assets/49e20cc6d444.webp", "url": "https://www.instagram.com/babycutenew/p/DR7Mn3MCIux/", "artist": 3}, {"src": "assets/404007f7b411.webp", "url": "https://www.instagram.com/didjeyashanti/p/Dfz18xigr4Y/", "artist": 2}, {"src": "assets/53bd9cd9985c.webp", "url": "https://www.instagram.com/tyomniytranjira/p/Dg-NXqcDX-u/", "artist": 1}, {"src": "assets/d8c65de728cd.webp", "url": "https://www.instagram.com/tyomniytranjira/p/DbJlWRxNK6Q/", "artist": 1}, {"src": "assets/892db738f653.webp", "url": "https://www.instagram.com/tyomniytranjira/p/CnxMsazpx2p/", "artist": 1}, {"src": "assets/022e195b7ba3.webp", "url": "https://www.instagram.com/lungscanceronline/p/DXKGy17CBNO/", "artist": 8}, {"src": "assets/f0a19623af60.webp", "url": "https://www.instagram.com/kinder_lil/p/DN1emYD0Kvo/", "artist": 4}, {"src": "assets/4fe972d6895a.webp", "url": "https://www.instagram.com/kinder_lil/p/DaiYsC3CDQ1/", "artist": 4}, {"src": "assets/e49bab8d998a.webp", "url": "https://www.instagram.com/kinder_lil/p/DNsWLoH0EBO/", "artist": 4}, {"src": "assets/c7de270bc1bf.webp", "url": "https://www.instagram.com/wysawysawysa/p/Dck8Q7wCG2e/", "artist": 7}, {"src": "assets/f6c32d834f51.webp", "url": "https://www.instagram.com/slohku/p/DdmSVIpCvlo/", "artist": 6}, {"src": "assets/a5c47e0a8ffc.webp", "url": "https://www.instagram.com/slohku/p/DcOUl4yis9g/", "artist": 6}, {"src": "assets/f6b6e829f9a5.webp", "url": "https://www.instagram.com/slohku/p/DJmHs8gMV69/", "artist": 6}, {"src": "assets/43f6eca36c4d.webp", "url": "https://www.instagram.com/wysawysawysa/p/DgyD3GYosAd/", "artist": 7}, {"src": "assets/c27f3fe593bc.webp", "url": "https://www.instagram.com/thenarcissus1/reel/DgXx7ThA5rA/", "artist": 5}, {"src": "assets/19b5d1918c24.webp", "url": "https://www.instagram.com/thenarcissus1/reel/DgSWysWAOhL/", "artist": 5}, {"src": "assets/4827a3f140b1.webp", "url": "https://www.instagram.com/highswxg/reel/Df7n_1Jozqz/", "artist": 0}, {"src": "assets/1df0020768b4.webp", "url": "https://www.instagram.com/highswxg/reel/Dcs1CVZoxso/", "artist": 0}];
let directStory=location.hash==='#live'||location.hash==='#rap';
function igMarkup(){
 return status(true)+`<section class="social4"><section class="profile4"><div class="scroll4"></div><nav class="tabs4" aria-label="Instagram"></nav></section><section class="picture4" hidden></section><section class="classic4" hidden></section></section>`
}
function bindSocial(v){
 const q=s=>v.querySelector(s),host=q('.social4'),main=q('.profile4'),page=q('.scroll4'),tabs=q('.tabs4'),pic=q('.picture4'),live=q('.classic4');
 const restore=k=>new Set(pref.get(k,'').split(',').filter(Boolean).map(Number).filter(n=>Number.isInteger(n)&&publications[n]));
 const liked=restore('instalikes'),marked=restore('instasaved'),seen=restore('instaseen');
 const order=[0,6,8,7,12,20,16,19,11,1,3,4,9,13,21,17,15,2,5,10,14,18,22,23];
 const labels=['HighSwag на клавишах','Телефон и игрушка','ROCK','В очках','Аудитория','Розы','Селфи','Кулон','У двери','Зелёная лестница','Маска','У машины','Вечер','Роза','В очках','Кепка','Цветы','Ночная улица','Вспышка','У стены','У микрофона','Ночной город','Из окна','Сцена'];
 const history4=[];
 let who=0,mode='browse',screen='feed',album=[],index=0,paused=false,held=null,progress=0,stamp=0,raf=0,gestureUntil=0,clicked=-1,clickTime=0,owner=0;
 const profileLink=i=>'https://www.instagram.com/'+members[i].tag+'/';
 const ico=n=>`<i aria-hidden="true" class="i4 c${n}"></i>`;
 const portrait=i=>`<span class="userFace u${i}${seen.has(i)?' seen4':''}"><span class="clip4"><img alt="" src="${members[i].avatar}"></span></span>`;
 const img=id=>`<span class="shot4"><img ${mode==="browse"&&screen==="feed"&&id!==0?'loading="lazy" decoding="async"':""} alt="${labels[id]}" src="${publications[id].src}"></span>`;
 const button=(key,value,label,content,pressed)=>`<button data-${key}="${value}" aria-label="${label}"${pressed==null?'':' aria-pressed="'+pressed+'"'}>${content}</button>`;
 const spring=(el,dir=1)=>{if(!reduced.matches)el.animate([{opacity:.42,transform:'translateX('+dir*7+'%) scale(.965,1.015)'},{transform:'translateX(-.4%) scale(1.003,.994)',opacity:1,offset:.77},{transform:'none'}],{duration:245,easing:'cubic-bezier(.15,.83,.3,1)'})};
 const back=button('back4','','Назад','<i class="return4"></i>');
 const coll=()=>button('saved4','','Сохранённое',ico(6));
 const name=i=>button('person',i,'Профиль '+members[i].name,'<b>'+members[i].tag+'</b>');
 const face=i=>button('story',i,'История '+members[i].name,portrait(i));
 const rail=()=>`<div class="guest4" role="group" aria-label="Истории">${members.map((m,i)=>`<div>${face(i)}${button('person',i,'Профиль '+m.name,'<small>'+(i?m.short:'Вы')+'</small>')} </div>`).join('')}</div>`;
 const actions=id=>`<div class="actions4">${button('like4',id,'Нравится',ico(liked.has(id)?1:0),liked.has(id))}${button('share4',id,'Поделиться оригиналом',ico(2))}${button('mark4',id,'Сохранить',ico(marked.has(id)?7:6),marked.has(id))}</div>`;
 const grid=list=>`<div class="tiles4">${list.map((id,j)=>button('pic',j,labels[id],img(id))).join('')}</div>`;
 const openLink=(href,label)=>`<a href="${href}" rel="noopener noreferrer" target="_blank" aria-label="${label} в Instagram">${label} ↗</a>`;
 function draw(restoreY=0,restoreX=0){
  const me=members[who],feed=screen==='feed',search=screen==='search',profile=screen==='profile';
  tabs.innerHTML=button('tab4','feed','Главная',ico(3),feed)+button('tab4','search','Поиск',ico(4),search)+button('stage4','','Reels',ico(5))+button('tab4','profile','Мой профиль HighSwag',portrait(0),profile&&!who);
  page.dataset.tab=screen;
  if(feed){
   page.innerHTML=`<div class="mast4"><span class="igWord" role="img" aria-label="Instagram"></span>${button('favorites','','Понравилось',ico(0))}</div>${rail()}<div class="posts4">${order.map(id=>{
    const i=publications[id].artist,m=members[i];
    return `<article class="post4"><div class="by4">${face(i)}${name(i)}${openLink(publications[id].url,'Оригинал')}</div>
    <div class="full4" data-photo="${id}" tabindex="0" role="button" aria-label="${labels[id]}. Смотреть фото">${img(id)}</div>${actions(id)}
    <div class="caption4">${name(i)}<span>${m.song}</span></div></article>`
   }).join('')}</div>`
  }else if(search){
   page.innerHTML=`<label class="find4">${ico(4)}<input data-find4 type="search" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Поиск по профилям" placeholder="Поиск"></label><div class="results4"></div>`;
   results('')
  }else if(profile){
   const count=me.photos.length;
   page.innerHTML=`<div class="mast4">${back}<strong>${me.tag}</strong>${coll()}</div><div class="profileBio4">${face(who)}<div><b>${me.name}</b><div class="counters4"><span><strong>${count}</strong>${count===1?'публикация':count<5?'публикации':'публикаций'}</span><span><strong>${me.count}</strong>подписчик${[0,1,6,8].includes(who)?'а':'ов'}</span></div></div></div><div class="bioLine4"><span>${me.song}</span>${openLink(profileLink(who),'Instagram')}</div>${grid(me.photos)}`
  }else{
   const fav=screen==='likes',items=[...(fav?liked:marked)].reverse();
   page.innerHTML=`<div class="mast4">${back}<strong>${fav?'Понравилось':'Сохранённое'}</strong></div>${items.length?grid(items):`<div class="empty4">${ico(fav?1:7)}<b>${fav?'Нажми дважды на фото':'Нажми на закладку под фото'}</b></div>`}`
  }
  page.scrollTop=restoreY;const railEl=q('.guest4');if(railEl)railEl.scrollLeft=restoreX;
 }
 function results(value){
  const term=value.trim().toLowerCase().replace(/^@/,'');
  q('.results4').innerHTML=members.map((m,i)=>(m.tag+' '+m.name+' '+m.song).toLowerCase().includes(term)?button('person',i,'Профиль '+m.name,portrait(i)+`<span><b>${m.tag}</b><small>${m.name}</small></span>`):'').join('')||'<p>Никого не нашли</p>'
 }
 function route(dest,i=0,rootPage=false){
  if(mode!=='browse')close();
  if(rootPage)history4.length=0;
  else if(screen!==dest||i!==who)history4.push([screen,who,page.scrollTop,q('.guest4')?.scrollLeft,q('[data-find4]')?.value]);
  screen=dest;who=i;draw();spring(page)
 }
 function like(id,force=false){
  if(liked.has(id)&&!force)liked.delete(id);else liked.add(id);
  pref.set('instalikes',[...liked].join(','));
  for(const b of host.querySelectorAll('[data-like4="'+id+'"]')){b.setAttribute('aria-pressed',String(liked.has(id)));b.innerHTML=ico(liked.has(id)?1:0)}
  if(liked.has(id)&&!reduced.matches){
   const at=mode==='browse'?q('[data-photo="'+id+'"]'):pic.querySelector('.full4');if(!at)return;
   const h=document.createElement('span');h.className='airHeart';h.innerHTML=ico(1);at.append(h);
   h.animate([{scale:'.38',opacity:0},{scale:'1.15',opacity:1,offset:.29},{scale:'.92',opacity:1,offset:.64},{scale:'.72',translate:'0 -28%',opacity:0}],{duration:680,easing:'ease-out'}).finished.then(()=>h.remove(),()=>h.remove())
  }
 }
 function bookmark(id){
  if(marked.has(id))marked.delete(id);else marked.add(id);
  pref.set('instasaved',[...marked].join(','));
  for(const b of host.querySelectorAll('[data-mark4="'+id+'"]')){b.setAttribute('aria-pressed',String(marked.has(id)));b.innerHTML=ico(marked.has(id)?7:6)}
 }
 async function share(id){
  const url=publications[id].url;
  try{if(navigator.share){await navigator.share({url});return}
  if(navigator.clipboard){await navigator.clipboard.writeText(url);notify('Ссылка скопирована');return}
  window.open(url,'_blank','noopener,noreferrer')}catch(err){if(err.name!=='AbortError')notify('Ссылка доступна в «Оригинале»')}
 }
 function close(){
  if(mode==='browse'){
   if(!history4.length){if(screen==='feed')return false;route('feed',0,true);return true}
   const [dest,i,y,x,term]=history4.pop();screen=dest;who=i;draw(y,x);
   if(term){q('[data-find4]').value=term;results(term);page.scrollTop=y}spring(page,-1);return true
  }
  cancelAnimationFrame(raf);raf=0;
  if(mode==='live'){live._stopFX?.();live.replaceChildren();live.hidden=true}
  else {pic.replaceChildren();pic.hidden=true;if(screen==='likes'||screen==='saved')draw(page.scrollTop)}
  held=null;main.inert=false;mode='browse';spring(main,-1);return true
 }
 function classic(){
  mode='live';main.inert=true;live.hidden=false;live.innerHTML=classicIg();live.querySelector('.status')?.remove();live._end=close;bindReel(live);spring(live)
 }
 function tick(t){
  if(mode!=='story')return;
  if(stamp&&!held&&!paused&&!document.hidden&&currentView===v&&!panel&&!stage.inert&&!v.inert&&overlay.hidden&&!S.asleep)progress+=Math.min(100,t-stamp);
  stamp=t;
  if(progress>=5000){step(1);return}
  if(!paused&&!held)pic.querySelector('.igSteps .now').style.transform='scaleX('+progress/5000+')';
  raf=requestAnimationFrame(tick)
 }
 function step(dir){
  if(index+dir<0){if(mode==='photo'){close();return}index=0}
  else if(index+dir>=album.length){close();return}
  else index+=dir;
  render(dir)
 }
 function render(dir=1){
  cancelAnimationFrame(raf);stamp=progress=0;
  const id=album[index],post=publications[id],m=members[owner],story=mode==='story';
  pic.classList.toggle('story4',story);
  pic.innerHTML=`${story?`<div class="igSteps">${album.map((_,n)=>`<span><i class="${n===index?'now':''}" style="transform:scaleX(${n<index?1:0})"></i></span>`).join('')}</div>`:''}
   <div class="by4">${story?'':back}${button('person',owner,'Профиль '+m.name,portrait(owner)+'<b>'+m.tag+'</b>')}${story?button('pause4','','Пауза','')+button('close4','','Закрыть',ico(8)):`<small>${index+1} / ${album.length}</small>`}</div>
   <div class="full4" data-photo="${id}">${img(id)}</div>
   <div class="end4">${actions(id)}${openLink(post.url,'Оригинал')}</div>`;
  spring(pic.querySelector('.full4'),dir);
  if(story){updatePause();raf=requestAnimationFrame(tick)}
 }
 function updatePause(){
  const b=q('[data-pause4]');b.setAttribute('aria-label',paused?'Продолжить':'Пауза');b.innerHTML=paused?'<i class="tri4"></i>':'<i class="pause4"></i>'
 }
 function show(i,list,j=0,story=false){
  if(!list.length)return;
  owner=i;album=list;mode=story?'story':'photo';index=j;paused=reduced.matches;main.inert=true;pic.hidden=false;clicked=-1;
  if(story){seen.add(i);pref.set('instaseen',[...seen].join(','));for(const el of page.querySelectorAll('.u'+i))el.classList.add('seen4')}
  render()
 }
 function openPhoto(id){const i=publications[id].artist;show(i,members[i].photos,members[i].photos.indexOf(id))}
 host.addEventListener('input',e=>{if(e.target.matches('[data-find4]'))results(e.target.value)});
 host.addEventListener('click',e=>{
  if(mode==='live')return;
  if(performance.now()<gestureUntil&&e.detail){e.preventDefault();return}
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if('tab4'in d)route(d.tab4,0,true);
  else if('stage4'in d)classic();
  else if('person'in d)route('profile',+d.person);
  else if('story'in d)show(+d.story,members[+d.story].photos,0,true);
  else if('pic'in d){
   if(screen==='profile')show(who,members[who].photos,+d.pic);
   else openPhoto([...(screen==='likes'?liked:marked)].reverse()[+d.pic])
  }
  else if('favorites'in d)route('likes');
  else if('saved4'in d)route('saved');
  else if('like4'in d)like(+d.like4);
  else if('share4'in d)share(+d.share4);
  else if('mark4'in d)bookmark(+d.mark4);
  else if('close4'in d||'back4'in d)close();
  else if('pause4'in d){paused=!paused;updatePause()}
 });
 host.addEventListener('pointerdown',e=>{
  if(mode==='live'||!e.isPrimary||e.button!==0)return;
  const r=e.target.closest('.guest4'),photo=e.target.closest('.full4');
  held={x:e.clientX,y:e.clientY,id:e.pointerId,time:performance.now(),photo,rail:r,left:r?.scrollLeft,y0:page.scrollTop};
  if(photo&&mode!=='browse')host.setPointerCapture(e.pointerId)
 });
 host.addEventListener('pointermove',e=>{
  if(held?.id!==e.pointerId||e.pointerType!=='mouse'||mode!=='browse')return;
  const dx=e.clientX-held.x,dy=e.clientY-held.y;
  if((held.rail&&Math.abs(dx)>5)||(held.photo&&Math.abs(dy)>5)){
   host.setPointerCapture(e.pointerId);
   if(held.rail)held.rail.scrollLeft=held.left-dx;else page.scrollTop=held.y0-dy;
   gestureUntil=performance.now()+165
  }
 });
 function release(e){
  if(held?.id!==e.pointerId)return;const a=held;held=null;
  if(e.type!=='pointerup'||a.rail)return;
  const dx=e.clientX-a.x,dy=e.clientY-a.y,t=performance.now();
  if(Math.abs(dx)>34&&Math.abs(dx)>Math.abs(dy)){
   gestureUntil=t+190;
   if(mode==='browse'){if(dx>0){if(!close())goBack('home')}else if(screen==='feed'&&a.photo)route('profile',publications[+a.photo.dataset.photo].artist)}
   else step(dx<0?1:-1)
  }else if(dy>36&&mode!=='browse'){gestureUntil=t+190;close()}
  else if(a.photo&&Math.hypot(dx,dy)<10&&t-a.time<270){
   if(mode==='story'){const r=host.getBoundingClientRect();step(e.clientX-r.left<r.width*.38?-1:1)}
   else {const id=+a.photo.dataset.photo;if(clicked===id&&t-clickTime<350)like(id,true);clicked=id;clickTime=t}
  }
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])host.addEventListener(type,release);
 host.addEventListener('keydown',e=>{
  if(mode==='live'||e.target.matches('input'))return;
  if(mode==='browse'&&e.key==='Enter'&&e.target.matches('.full4'))openPhoto(+e.target.dataset.photo);
  if(mode!=='browse'&&['ArrowRight','ArrowLeft'].includes(e.key)){step(e.key==='ArrowRight'?1:-1);e.preventDefault()}
 });
 v._stopFX=()=>{cancelAnimationFrame(raf);live._stopFX?.();held=null};
 v._abortGesture=()=>{held=null;live._abortGesture?.()};
 v._dismiss=close;draw();if(directStory){directStory=false;classic()}
}

function gptScreen(){
 return status(true)+`<section class="gpt4" data-parent="home"><h2 tabindex="-1" class="gptTitle4">ChatGPT</h2>
  <div class="gptAnswer4" aria-hidden="true"><canvas class="orbit4" width="600" height="600"></canvas><div class="gptPuppet4"></div><canvas class="orbit4" width="600" height="600"></canvas><div class="gptThink4"><i></i><i></i><i></i></div></div>
  <div class="gptText4" role="status" aria-live="polite">ChatGPT думает…</div>
 </section>`
}
function neuralOrbit(card){
 const surfaces=Array.from(card.querySelectorAll('.orbit4'),c=>c.getContext('2d'));
 let lastFrame=-1;
 const clamp=x=>Math.min(1,Math.max(0,x));
 return function draw(clock){
  if(reduced.matches||surfaces.some(s=>!s))return;
  if(clock-lastFrame<16&&lastFrame>=0||lastFrame>3360)return;
  lastFrame=clock;
  for(const g of surfaces){g.setTransform(6,0,0,6,0,0);g.clearRect(0,0,100,100)}
  const spin=Math.min(1.77,clock/1000),death=Math.max(0,clock-1770);
  const pts=[];
  for(let k=0;k<2;k++){
   const tilt=k?-.54:.48,a=Math.cos(tilt),b=Math.sin(tilt);
   for(let j=0;j<4;j++){
    const t=j*Math.PI/2+spin*(k?-2.45:2.78)+k;
    const z=Math.sin(t),x=43*Math.cos(t),y=14*z;
    const age=clamp((death-42*(k*4+j))/720);
    let u=50+x*a-y*b,v=48-2*Math.sin(spin*3.8)+x*b+y*a;
    const bottom=91-Math.abs(50-u)*.065,fall=clamp(age*1.6);
    v+=(bottom-v)*fall*fall-5.8*Math.sin(clamp((age-.625)/.375)*Math.PI);
    u+=Math.sign(u-50)*Math.min(47-Math.abs(50-u),8)*age;
    const size=(j===0?2.45:j===2?1.95:1.24)*(1+.23*z);
    pts.push({u,v,z,size,k,age});
   }
  }
  pts.sort((a,b)=>a.z-b.z);
  for(const {u,v,z,size:r,k,age} of pts){
   const g=surfaces[+(z>0||age>.94)];
   g.save();g.translate(u,v);
   if(age>.61){g.fillStyle='rgba(8,3,44,.42)';g.beginPath();g.ellipse(.5,r,1.3*r,.38*r,0,0,Math.PI*2);g.fill()}
   const squish=Math.exp(-((age-.63)**2)/.003)*.31;
   g.scale(1+squish,1-squish);
   const p=g.createRadialGradient(-r*.36,-r*.47,0,0,0,r);
   [ [0,'#fffdf9'],[.26,k?'#fff5ec':'#baeeff'],[.65,k?'#d8badd':'#7fcaff'],[.92,k?'#756192':'#2e47ab'],[1,k?'#bd9bd9':'#8bcdfd'] ].forEach(([stop,color])=>p.addColorStop(stop,color));
   g.fillStyle=p;g.beginPath();g.ellipse(0,0,r,r*.973,z,0,Math.PI*2);g.fill();g.restore()
  }
 }
}

function bindGPT(v){
 const card=v.querySelector('.gpt4'), label=card.querySelector('.gptText4'),orbit=neuralOrbit(card);
 let last=0,elapsed=0,failed=false,frame=0;
 function tick(t){
  if(v!==currentView||S.route!=='chatgpt'||!v.isConnected)return;
  if(last&&!document.hidden&&!v.inert&&!stage.inert&&!panel&&overlay.hidden&&!S.asleep&&!S.off)elapsed+=Math.min(100,t-last);
  last=t;
  orbit(elapsed);
  if(!failed&&elapsed>1770){
   failed=true;card.classList.add('outOfWords');label.innerHTML='ChatGPT <span>не смог сказать</span>';
   feedback.haptic('tap');
  }
  if(elapsed>(reduced.matches?4430:3930)){
   S.recent=S.recent.filter(k=>k!=='chatgpt');goBack('home');return
  }
  frame=requestAnimationFrame(tick)
 }
 v._stopFX=()=>cancelAnimationFrame(frame);frame=requestAnimationFrame(tick)
}

function pianoPage(){
 return status(true)+`<section class="race4" data-fine tabindex="0" role="button" aria-label="Бег по пианино. Прыжок касанием или пробелом. Свайп влево — домой.">
 <div aria-hidden="true" class="sky4"><i></i><i></i><i></i><i></i><i></i><i></i></div>
 <div class="city4" aria-hidden="true">${Array.from({length:13},(_,i)=>'<i style="height:'+([25,34,19,31,43,30,18,26,38,30,41,20,28][i])+'cqw"></i>').join('')}</div>
 <canvas aria-hidden="true" width="600" height="900"></canvas>
 <div class="stats4"><span>Счёт<b>0</b></span><span>Рекорд<b>0</b></span></div>
 <strong class="end4" role="status"></strong>
 <span class="jump4">Коснись, чтобы прыгнуть</span>
 </section>`
}
function launchPiano(){
 if(S.route!=='home'||homeEdit||!overlay.hidden||panel||S.asleep||S.off||currentView?.inert)return;
 warmGuide();homePage=0;feedback.haptic('tap');sound();transition('piano','toPiano')
}
function bindPiano(v){
 warmGuide();
 const court=v.querySelector('.race4'),canvas=court.querySelector('canvas'),g=canvas.getContext('2d',{alpha:true});
 const [scoreNode,bestNode]=court.querySelectorAll('b'),end=court.querySelector('.end4'),note=court.querySelector('.jump4');
 const walls=[17,44,40,16,38,20].map(id=>{let img=new Image();img.src=material['f'+id];return img});
 const pi=Math.PI,s=Math.sin,co=Math.cos,clamp=x=>Math.max(0,Math.min(1,x)),peak=t=>Math.abs(s((t-.22)*pi/.213));
 const parts=[[55,7,450,525],[1024,100,480,382],[97,535,397,485],[590,554,351,459]];
 function draw(n,x,y,w,r,px,py){
 const [l,t,b,h]=parts[n],height=h*w/b;
 g.save();g.translate(x,y);g.rotate(r);g.drawImage(runnerArt,l/1536*runnerArt.naturalWidth,t/1024*runnerArt.naturalHeight,b/1536*runnerArt.naturalWidth,h/1024*runnerArt.naturalHeight,-w*px,-height*py,w,height);g.restore()
 }
 function actor(t,x){
 const phase=(t-.22)*pi/.213,leg=s(phase),lift=co(phase),hop=2.2*peak(t);
 const arm=s(phase*2+.45);
 g.save();g.translate(x,87.5-hop);g.scale(.073,.073);
 if(runnerArt.naturalWidth){
 draw(1,-22,-111,195,.25+.18*s(phase),.892,.228);
 for(const d of [1,-1])draw(d===1?2:3,d*16,-9-36*Math.max(0,d*lift),d===1?162:151,-d*leg*.77+.05,d===1?.277:.28,.109);
 g.save();g.rotate(.02+.082*arm);
 draw(0,0,0,231,0,.5,.92);
 if(beanie.naturalWidth){
 g.translate(-12,-183);g.rotate(-.18+.019*s(phase));g.drawImage(beanie,-86,-141,159,153)
 }
 g.restore();
 }else if(waveArt.naturalWidth)g.drawImage(waveArt,-135,-252,275,411);
 g.restore()
 }

 const X=23,floor=104,key=100/11,good=img=>img.complete&&img.naturalWidth>0;
 let newBest=false,score=0,best=Number(pref.get('piano-record',0))||0,dist=0,flight=0,elapsed=0,fall=false,prev=0,raf=0,barriers=[],held=null,waiting=false,deadAt=0,buffer=0,stopped=false;
 const jumpSec=.89;
 bestNode.textContent=best;
 function reset(){
  fall=false;newBest=false;waiting=false;flight=0;buffer=0;score=0;dist=0;elapsed=0;scoreNode.textContent='0';end.textContent='';note.textContent='Коснись, чтобы прыгнуть';
  court.classList.remove('lost4');barriers=[{x:134,id:0,size:18,counted:false}];
 }
 function action(){
  if(stopped||panel||v.inert||!overlay.hidden||S.asleep||S.off)return;
  if(fall){
   if(performance.now()-deadAt<365)return;
   reset();feedback.haptic('tap');sound();prev=0;raf=requestAnimationFrame(loop);return
  }
  if(waiting){waiting=false;note.textContent='Коснись, чтобы прыгнуть';prev=0}
  if(flight>0&&flight<jumpSec-.115)return;
  buffer=.13;feedback.haptic('tap');sound()
 }
 function fail(){
  fall=true;deadAt=performance.now();court.classList.add('lost4');end.textContent=newBest?'Рекорд!':'Мимо!';note.textContent='Коснись, чтобы ещё раз';
  feedback.haptic('hardware');sound('lock')
 }
 function step(dt){
  elapsed+=dt;const speed=Math.min(78,42+elapsed*.57+score*.35),dx=dt*speed;
  dist+=dx;
  if(buffer>0&&flight===0){flight=.0001;buffer=0}
  buffer=Math.max(0,buffer-dt);
  if(flight>0){flight+=dt;if(flight>=jumpSec)flight=0}
  const a=flight/jumpSec,h=33*4*a*(1-a);
  for(const w of barriers){
   w.x-=dx;
   if(!w.counted&&w.x>X-4.9&&w.x<X+w.size*.30+2.9&&h<w.size*.65){fail();return}
   if(!w.counted&&w.x<=X-4.9){
    w.counted=true;scoreNode.textContent=++score;
    if(score>best){newBest=true;best=score;bestNode.textContent=score;pref.set('piano-record',best)}
    if(!reduced.matches)scoreNode.animate([{transform:'scale(1.34,.81)'},{transform:'scale(.96,1.1)'},{transform:'none'}],{duration:245})
   }
  }
  if(barriers[0].x< -15)barriers.shift();
  const last=barriers[barriers.length-1];
  if(last.x<104)barriers.push({x:last.x+speed*(1.16+Math.random()*.55)+6,id:(last.id+1+Math.floor(Math.random()*(walls.length-1)))%walls.length,size:17+Math.random()*3,counted:false})
 }
 function paint(){
  const a=flight/jumpSec,h=33*4*a*(1-a),t=.22+dist/key*.213;
  g.setTransform(6,0,0,6,0,0);g.clearRect(0,0,100,150);
  const mod=dist%key,n=Math.floor(dist/key);
  g.fillStyle='#100d18';g.fillRect(0,97,100,23);
  for(let i=0;i<13;i++){
   const x=i*key-mod,j=(i+n)%4,k=[31,134,237,340][j],d=flight?0:clamp(1-Math.abs(X-x-key*.5)/key)*(1-.73*peak(t))*2.2;
   if(good(keysArt)){
    g.drawImage(keysArt,k,62,103,170,x+.05,99+d,key-.1,17.1);
    g.drawImage(keysArt,k+4,408,94,26,x+.05,116+d,key-.1,3.2)
   }else{g.fillStyle='#f8eed4';g.fillRect(x+.18,99+d,key-.36,20)}
  }
  for(let i=-1;i<4;i++)if(good(keysArt))g.drawImage(keysArt,29,18,415,48,4*key*i-dist%(4*key),94.5,key*4+.05,5.2);
  g.save();g.fillStyle='#120b1d66';g.beginPath();g.ellipse(X,floor+1,8-.09*h,1.65,0,0,2*pi);g.fill();g.restore();
  for(let w of barriers){
   const img=walls[w.id],b=w.size;
   if(w.x-b*.5>100)continue;
   g.save();g.translate(w.x,floor-1);g.fillStyle='#0c081888';g.beginPath();g.ellipse(0,1.5,b*.37,1.3,0,0,pi*2);g.fill();
   if(!reduced.matches)g.rotate(.052*s(6*elapsed+w.id));
   if(good(img))g.drawImage(img,-b/2,-b+2,b,b);
   else{g.fillStyle='#e7a334';g.beginPath();g.arc(0,-6,6,0,pi*2);g.fill()}g.restore()
  }
  g.save();g.translate(X,floor-h);g.rotate(fall?-.44:flight?.2*(1-2*a):.03);g.scale(1.13,1.13);g.translate(0,-99);
  actor(flight?.22+.106*(.7+.3*s(pi*a)):t,0);g.restore()
 }
 function loop(now){
  if(stopped||v!==currentView||!v.isConnected)return;
  if(!fall)raf=requestAnimationFrame(loop);
  if(document.hidden||panel||stage.inert||v.inert||!overlay.hidden||S.asleep||S.off){
   if(elapsed>.12&&!fall){waiting=true;note.textContent='Коснись, чтобы продолжить'}
   prev=0;return
  }
  if(waiting)return;
  if(![keysArt,runnerArt,beanie,walls[0]].every(i=>i.complete)){prev=0;return}
  let dt=prev?Math.min(.08,(now-prev)/1000):0;prev=now;
  while(dt>0&&!fall){const sub=Math.min(1/90,dt);step(sub);dt-=sub}
  paint();if(fall)cancelAnimationFrame(raf)
 }
 function keyJump(e){
  if(e.repeat||panel||!overlay.hidden||v.inert||S.asleep||stopped)return;
  if([' ','ArrowUp','Enter'].includes(e.key)&&!e.target.closest('button,input,a')){e.preventDefault();action()}
  if(e.key==='ArrowLeft'){e.preventDefault();transition('home','fromPiano')}
 }
 function blur(){if(!fall&&elapsed>.1){waiting=true;note.textContent='Коснись, чтобы продолжить';prev=0}}
 court.addEventListener('pointerdown',e=>{if(e.button||!e.isPrimary)return;held={x:e.clientX,y:e.clientY,id:e.pointerId};court.setPointerCapture(e.pointerId)});
 court.addEventListener('pointerup',e=>{if(e.pointerId!==held?.id)return;let dx=e.clientX-held.x,dy=e.clientY-held.y;held=null;if(dx< -36&&-dx>Math.abs(dy)){transition('home','fromPiano');return}if(Math.abs(dx)<34||dy< -20)action()});
 court.addEventListener('pointercancel',()=>held=null);
 court.addEventListener('click',e=>{if(e.detail===0)action()});
 document.addEventListener('keydown',keyJump);document.addEventListener('visibilitychange',blur);
 v._stopFX=()=>{stopped=true;cancelAnimationFrame(raf);document.removeEventListener('keydown',keyJump);document.removeEventListener('visibilitychange',blur)};
 reset();raf=requestAnimationFrame(loop)
}

const hash=location.hash.slice(1),smashLink=document.documentElement.dataset.clay==='smash'||hash==='smash'||hash==='replay',
 initial=smashLink?'home':hash==='live'||hash==='rap'?'ig':hash;
if(hash==='live'||hash==='rap')reelState.page=hash==='live'?3:4;
if((!initial||initial==='lock'||initial==='guide')&&!pref.get('piano-v2','')){
 const prep=()=>{if(!S.off)warmGuide()};
 root.addEventListener('pointerdown',prep,{passive:true,once:true});
 if(!navigator.connection?.saveData)window.addEventListener('load',()=>setTimeout(prep,260),{once:true});
}
if(['chatgpt','soundcloud','store','chats','pack','calls','ig','piano','home','gold','tee','music','shows','photos','contact','settings'].includes(initial)){S.resumeRoute=initial;if(inventory[initial])product=initial;transition(initial,'instant');}else {if(initial==='guide')pref.set('piano-v2','');transition('lock','instant')}refreshClock();
if(smashLink)sculpt.openSmash(hash==='replay'||new URLSearchParams(location.search).has('replay'));
})();

