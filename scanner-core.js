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
  // Heurística local (sin IA): luminosidad media y nitidez como varianza del Laplaciano
  // sobre una imagen en gris. Los umbrales son orientativos y deben ajustarse con fotos reales.
  function frameQuality(gray, width, height) {
    const w=Number(width), h=Number(height);
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 3 || h < 3 || !gray || gray.length < w*h) {
      throw new RangeError("Imagen inválida para medir calidad");
    }
    let sum=0;
    const n=w*h;
    for (let i=0;i<n;i++) sum+=gray[i];
    const brightness=sum/n;
    let lapSum=0, lapSq=0, m=0;
    for (let y=1;y<h-1;y++) for (let x=1;x<w-1;x++) {
      const i=y*w+x;
      const lap=4*gray[i]-gray[i-1]-gray[i+1]-gray[i-w]-gray[i+w];
      lapSum+=lap; lapSq+=lap*lap; m++;
    }
    const mean=lapSum/m;
    const sharpness=lapSq/m-mean*mean;
    const warnings=[];
    if (brightness < 55) warnings.push("poca luz");
    if (brightness > 225) warnings.push("sobreexpuesta");
    if (sharpness < 60) warnings.push("borrosa");
    return Object.freeze({brightness:Math.round(brightness), sharpness:Math.round(sharpness), warnings:Object.freeze(warnings)});
  }
  window.JCS_SCANNER_CORE=Object.freeze({canCapture,imageSize,frameQuality});
})();
