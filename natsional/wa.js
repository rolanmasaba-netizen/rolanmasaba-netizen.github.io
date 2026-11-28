// Кнопка WhatsApp в контактах (номер совпадает с телефоном в 2ГИС)
(function(){
  var b=document.querySelector('#contacts .btns'); if(!b) return;
  var a=document.createElement('a');
  a.className='btn btn-light'; a.href='https://wa.me/79899599994'; a.target='_blank'; a.rel='noopener';
  a.textContent='WhatsApp'; b.appendChild(a);
})();
