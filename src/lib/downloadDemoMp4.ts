export async function triggerDemoMp4Download(): Promise<void> {
  const res = await fetch('/api/demo/video.mp4');
  if (!res.ok) {
    let msg = 'Unable to generate MP4 demo video.';
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'dobato-demo-walkthrough.mp4';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
