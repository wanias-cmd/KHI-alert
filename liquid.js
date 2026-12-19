// Do the same thing for every button with the class "liquid"
document.querySelectorAll('.liquid').forEach(function (button) {
  // remember where the pointer is, so the liquid starts from there
  function moveTo(event) {
    var box = button.getBoundingClientRect();
    button.style.setProperty('--x', (event.clientX - box.left) + 'px');
    button.style.setProperty('--y', (event.clientY - box.top) + 'px');
  }
  button.addEventListener('pointerenter', moveTo);
  button.addEventListener('pointerleave', moveTo);

  // play the ripple ring on click
  button.addEventListener('pointerdown', function (event) {
    moveTo(event);
    var ripple = button.querySelector('.ripple');
    ripple.classList.remove('go');
    void ripple.offsetWidth; // restarts the animation
    ripple.classList.add('go');
  });
});
