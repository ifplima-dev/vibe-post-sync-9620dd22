export const generateVideoThumbnail = (file: File): Promise<string | undefined> => {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;

    const objectUrl = URL.createObjectURL(file);
    video.src = objectUrl;

    video.onloadeddata = () => {
      // Seek to 1 second to avoid black frames
      video.currentTime = Math.min(1, video.duration / 2);
    };

    video.onseeked = () => {
      try {
        const canvas = document.createElement("canvas");
        const aspectRatio = video.videoWidth / video.videoHeight;
        
        // Generate thumbnail at 160px width
        canvas.width = 160;
        canvas.height = Math.round(160 / aspectRatio);
        
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const thumbnailUrl = canvas.toDataURL("image/jpeg", 0.7);
          URL.revokeObjectURL(objectUrl);
          resolve(thumbnailUrl);
        } else {
          URL.revokeObjectURL(objectUrl);
          resolve(undefined);
        }
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(undefined);
      }
    };

    video.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(undefined);
    };

    // Timeout fallback after 5 seconds
    setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
      resolve(undefined);
    }, 5000);
  });
};

