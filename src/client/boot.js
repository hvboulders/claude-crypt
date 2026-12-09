// Final boot file. Everything above is only definitions; starting timers and
// the render loop here guarantees every module has loaded before the first frame.
setInterval(sendInput, 33);
requestAnimationFrame(frame);
$('ctlBtn').style.display = 'none';
