(function(){
  var palette=['liquid-blue','liquid-teal','liquid-gold'];
  function liquidize(button){
    if(!button||button.tagName!=='BUTTON'||button.classList.contains('liquid'))return;
    if(button.closest('header'))return;
    if(button.closest('.type-menu,.icon-picker,.auth-tabs')||button.classList.contains('auth-close')||button.classList.contains('auth-tab')||button.classList.contains('menu-button'))return;
    if(button.closest('.acts')||button.closest('.share-actions')||button.classList.contains('sb')){
      button.classList.add('liquid');
      if(button.classList.contains('alert-still'))button.classList.add('liquid-alert-still');
      if(button.classList.contains('alert-fixed'))button.classList.add('liquid-alert-fixed');
      if(button.classList.contains('alert-flag'))button.classList.add('liquid-alert-flag');
      if(!button.classList.contains('liquid-blue')&&!button.classList.contains('liquid-teal')&&!button.classList.contains('liquid-gold')){
        button.classList.add(palette[0]);
      }
    }
  }
  function prepare(button){
    if(!button.classList.contains('liquid'))return;
    if(!button.querySelector('.blob')){
      var blob=document.createElement('span');blob.className='blob';button.insertBefore(blob,button.firstChild);
    }
    if(!button.querySelector('.ripple')){
      var ripple=document.createElement('span');ripple.className='ripple';button.insertBefore(ripple,button.firstChild);
    }
    if(!button.querySelector('.label')){
      var label=document.createElement('span');label.className='label';
      Array.prototype.slice.call(button.childNodes).forEach(function(node){
        if(node!==button.querySelector('.blob')&&node!==button.querySelector('.ripple'))label.appendChild(node);
      });
      button.appendChild(label);
    }
  }
  function scan(root){
    (root||document).querySelectorAll('button').forEach(function(b){liquidize(b);prepare(b)});
  }
  function move(event,button){
    var box=button.getBoundingClientRect();
    button.style.setProperty('--x',(event.clientX-box.left)+'px');
    button.style.setProperty('--y',(event.clientY-box.top)+'px');
  }
  document.addEventListener('pointerdown',function(e){
    var button=e.target.closest&&e.target.closest('button.liquid');
    if(!button||button.disabled)return;
    prepare(button);move(e,button);
    var ripple=button.querySelector('.ripple');
    if(ripple){ripple.classList.remove('go');void ripple.offsetWidth;ripple.classList.add('go')}
  });
  document.addEventListener('pointerenter',function(e){
    var button=e.target.closest&&e.target.closest('button.liquid');
    if(button&&!button.disabled)move(e,button);
  },true);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){scan(document)});
  else scan(document);
  new MutationObserver(function(){scan(document)}).observe(document.documentElement,{childList:true,subtree:true});
})();
