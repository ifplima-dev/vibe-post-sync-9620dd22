// Instagram's publishing API requires JPEG images. Preserve the original file; convert only the upload copy.
export async function instagramJPEG(file: File): Promise<File> {
  if(file.type==='image/jpeg')return file;
  if(!['image/png','image/webp'].includes(file.type))throw new Error('Para o Instagram, use imagens JPEG, PNG ou WebP.');
  const bitmap=await createImageBitmap(file);
  try {
    const scale=Math.min(1,2048/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
    const context=canvas.getContext('2d');if(!context)throw new Error('Não foi possível preparar a imagem para o Instagram.');
    context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Falha ao converter a imagem.')),'image/jpeg',0.9));
    return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'});
  } finally {bitmap.close();}
}
