// A drawn, fictional test subject. No webcam, people, or personal data.
// Blinkpress synthetic input, rendered in a local browser for an offline test.
function synthetic(closed) {
 const img=document.createElement('canvas');
 img.width=640;img.height=480;
 const c=img.getContext('2d');
 const disk=(x,y,a,b,color)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,0,0,Math.PI*2);c.fill()};
 const grad=(x,y,r,colors)=>{
   let g=c.createRadialGradient(x,y,0,x,y,r);
   colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
   return g;
 };
 const path=(str,color,w)=>{c.beginPath();if(w){c.strokeStyle=color;c.lineWidth=w;c.stroke(new Path2D(str))}
 else{c.fillStyle=color;c.fill(new Path2D(str))}};
 c.fillStyle='#80c7bb';c.fillRect(0,0,640,480);
 c.translate(320,221);
 disk(0,288,216,88,'#456674');
 disk(0,175,67,72,'#b67e66');
 disk(0,-45,157,183,'#38271d');
 for (let i of [-1,1])disk(i*131,5,24,39,'#cb896a');
 disk(0,0,141,182,grad(-13,-45,228,['#ffd8b8','#f6c7a2','#ce8c67','#8a4b36']));
 path('M-128 -35 Q-115 -129 -35 -153 Q120 -126 132 -49 Q141 -208 -17 -219 Q-164 -188 -128 -35','#442d20');
 for (let i of [-1,1]) {
   c.save();c.scale(i,1);
   disk(60,-25,60,45,grad(60,-20,46,['#663127','#8a5745ba','#ce977200']));
   path('M20 -47 Q62 -72 102 -48 Q66 -60 27 -40Z','#452e24');
   if(!closed){
    path('M25 -12 Q52 -49 96 -19 Q63 6 25 -12','#f8f6e9');
    disk(60,-18,14,14,'#4e3228');disk(60,-18,9,9,'#130e0c');
    disk(55,-22,3,3,'white');
    path('M25 -12 Q52 -49 96 -19','#422a24',4);
    path('M25 -12 Q63 6 96 -19','#a36351',2);
   } else {
    path('M25 -13 Q60 1 96 -18','#ffe0b2',10);
    path('M25 -13 Q60 1 96 -18','#41231c',4);
   }
   disk(82,40,42,39,grad(82,40,41,['#ea8d7b','#da7f5c00']));
   path('M10 -25 Q12 7 25 39 Q23 58 0 54 L0 -21',grad(19,33,36,['#b97c5f','#f2b28800']));
   disk(15,49,6,3,'#865846');
   c.restore();
 }
 disk(0,38,14,12,grad(0,30,21,['#ffd9b3','#e6a07700']));
 path('M-52 87 Q-18 74 0 79 Q18 74 52 87 Q0 123 -52 87','#bb6252');
 path('M-53 86 Q0 96 53 86','#713b31',3);
 disk(0,140,35,18,grad(0,140,29,['#f5c299','#ffb9a000']));
 return img;
}

// Program the lid closures, then let the on-device model find the pulses.
// 25 fps for 16 seconds, plus a warm-up for the open-eye baseline.
function drawClosedAt(i) {
  return [66,85,170,189,274,293].some(start => i >= start && i < start+5);
}
async function measureDrawing() {
  const model = await createLocalLandmarker(), eyes = new Eyes();
  const open = synthetic(false), shut = synthetic(true);
  const rows = [], scores = [];
  try {
    for (let i = -10; i < 400; i++) {
      const at = 1000 + i * 40;
      const result = model.detectForVideo(drawClosedAt(i) ? shut : open, at);
      const pulse = eyes.next(result, at);
      if (i < 0) continue;
      if (result.faceLandmarks.length !== 1 || pulse?.type !== 'sample')
        throw new Error('Drawing not detected at frame ' + i);
      const pair = ['eyeBlinkLeft','eyeBlinkRight'].map(n =>
        result.faceBlendshapes[0].categories.find(c => c.categoryName === n).score);
      scores.push(pair.map(x => +x.toFixed(5)));
      rows.push({at,closed:pulse.closed});
    }
    return {rows,scores};
  } finally {
    model.close();
  }
}
