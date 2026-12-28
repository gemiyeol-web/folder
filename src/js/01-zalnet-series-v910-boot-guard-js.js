
(function(){
  var docEl = document.documentElement;
  var isDark = false;
  try {
    var pDoc = window.parent && window.parent !== window ? window.parent.document.documentElement : null;
    if (pDoc && (pDoc.classList.contains('dark') || pDoc.classList.contains('zalnet-dark') || pDoc.getAttribute('data-zalnet-theme') === 'dark')) isDark = true;
  } catch (e) {}
  if (!isDark) {
    try {
      var pref = localStorage.getItem('zalnet_app_theme_pref') || localStorage.getItem('zalnet_theme') || '';
      if (pref === 'dark') isDark = true;
      else if (pref !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) isDark = true;
    } catch (e) {}
  }
  docEl.classList.add('zalnet-v910-booting');
  if (isDark) docEl.classList.add('zalnet-v910-boot-dark');
  function reveal(){
    docEl.classList.remove('zalnet-v910-booting');
    docEl.classList.add('zalnet-v910-revealing');
    setTimeout(function(){
      docEl.classList.remove('zalnet-v910-revealing');
      docEl.classList.remove('zalnet-v910-boot-dark');
    }, 180);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ setTimeout(reveal, 160); });
  else setTimeout(reveal, 160);
})();

{{shared:windowed-rows.js}}
