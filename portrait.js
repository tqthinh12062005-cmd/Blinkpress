// A fictional adult, four successive poses. No live video or user data.
// At 25 fps the lids move through each pose, stay shut briefly and reopen.
function poseAt(index) {
  for (const [start,hold] of [[65,2],[84,2],[170,2],[187,1],[268,2],[289,3]]) {
    const j=index-start;
    if (j>=0 && j<4+hold) return j<2 ? j+1 : j<2+hold ? 3 : 4+hold-j;
  }
  return 0;
}
async function portraitCells(src='portrait-frames.png') {
  const source=new Image();
  source.src=src;
  await source.decode();
  return [0,1,2,3].map(k=>{
    const image=document.createElement('canvas');
    image.width=620; image.height=620;
    const c=image.getContext('2d');
    c.drawImage(source,3+627*(k%2),3+627*Math.floor(k/2),620,620,0,0,620,620);
    return image;
  });
}
async function measurePortrait(src) {
  const cells=await portraitCells(src), model=await createLocalLandmarker(), eyes=new Eyes();
  const rows=[], scores=[];
  try {
    // Ten open-eye pre-roll frames for the detector baseline.
    for(let i=-10; i<400; i++){
      const at=1000+40*i;
      const result=model.detectForVideo(cells[poseAt(i)],at);
      const sample=eyes.next(result,at);
      if(i<0)continue;
      if(result.faceLandmarks.length!==1 || sample?.type!=='sample')
        throw Error('No measurement at frame '+i+' '+sample?.message);
      const pair=['eyeBlinkLeft','eyeBlinkRight'].map(name=>
        result.faceBlendshapes[0].categories.find(s=>s.categoryName===name).score);
      scores.push(pair.map(x=>+x.toFixed(5)));
      rows.push({at,closed:sample.closed});
    }
    return {rows,scores};
  } finally {
    model.close();
  }
}
