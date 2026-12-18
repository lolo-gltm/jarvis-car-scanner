// JARVIS Car Scanner · utilidades puras de captura
(() => {
  "use strict";
  function canCapture(captureCount, maxCaptures, videoReady) {
    return Number.isInteger(captureCount) && Number.isInteger(maxCaptures) &&
      captureCount >= 0 && maxCaptures > 0 && captureCount < maxCaptures && videoReady === true;
  }
  function imageSize(width, height, maxSide = 1600) {
    const w=Number(width),h=Number(height),limit=Number(maxSide);
    if (![w,h,limit].every(Number.isFinite)||w<=0||h<=0||limit<=0) throw new RangeError("Dimensiones de imagen inválidas");
    const scale=Math.min(1,limit/Math.max(w,h));
    return Object.freeze({width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))});
  }
  // Calidad de imagen sobre una muestra RGBA pequeña: brillo medio (0-255)
  // y nitidez como varianza del laplaciano de la luminancia.
  function imageQuality(data, width, height) {
    const w=Number(width),h=Number(height);
    if (!data||!Number.isInteger(w)||!Number.isInteger(h)||w<3||h<3||data.length<w*h*4) throw new RangeError("Muestra de imagen inválida");
    const lum=new Float32Array(w*h);let sum=0;
    for (let i=0,p=0;i<w*h;i++,p+=4){const y=0.299*data[p]+0.587*data[p+1]+0.114*data[p+2];lum[i]=y;sum+=y;}
    let n=0,mean=0,m2=0;
    for (let y=1;y<h-1;y++) for (let x=1;x<w-1;x++){
      const i=y*w+x;const l=lum[i-1]+lum[i+1]+lum[i-w]+lum[i+w]-4*lum[i];
      n++;const d=l-mean;mean+=d/n;m2+=d*(l-mean);
    }
    const brightness=Math.round(sum/(w*h)),sharpness=Math.round(n>1?m2/(n-1):0);
    const light=brightness<55?"baja":brightness>225?"excesiva":"ok";
    const focus=sharpness<40?"borrosa":sharpness<90?"aceptable":"nítida";
    return Object.freeze({brightness,sharpness,light,focus,ok:light==="ok"&&focus!=="borrosa"});
  }
  window.JCS_SCANNER_CORE=Object.freeze({canCapture,imageSize,imageQuality});
})();
