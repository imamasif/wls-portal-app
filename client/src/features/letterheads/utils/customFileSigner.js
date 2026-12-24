import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';

export const CUSTOM_CANVAS_WIDTH = 680;

let localPdfJsCache = null;

async function getLocalPdfJs() {
  if (localPdfJsCache) return localPdfJsCache;
  const mod = await import('pdfjs-dist');
  localPdfJsCache = mod.default || mod;
  if (localPdfJsCache.GlobalWorkerOptions) {
    localPdfJsCache.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  }
  return localPdfJsCache;
}

function extractLinesFromTextContent(textContent) {
  const items = (textContent?.items || []).filter((it) => typeof it.str === 'string' && it.str.length > 0);
  if (!items.length) return '';
  let out = '';
  let lastY = null;
  for (const it of items) {
    const curY = Array.isArray(it.transform) ? Math.round(it.transform[5]) : null;
    if (lastY !== null && curY !== null && Math.abs(curY - lastY) > 4) {
      out += '\n';
    } else if (out && !out.endsWith(' ') && !out.endsWith('\n')) {
      out += ' ';
    }
    out += it.str;
    if (curY !== null) lastY = curY;
  }
  return out
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function hexToRgbColor(hex, fallback = [15, 23, 42]) {
  try {
    const clean = String(hex || '').replace('#', '').trim();
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16) / 255;
      const g = parseInt(clean.slice(2, 4), 16) / 255;
      const b = parseInt(clean.slice(4, 6), 16) / 255;
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return rgb(r, g, b);
      }
    }
  } catch {
    // use fallback
  }
  return rgb(fallback[0] / 255, fallback[1] / 255, fallback[2] / 255);
}

function formatNumericDisplay(val, fmt) {
  const num = Number(val || 0);
  if (fmt === 'currency') {
    return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (fmt === 'decimal') {
    return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (fmt === 'integer') {
    return Math.round(num).toLocaleString('en-US');
  }
  if (fmt === 'percent') {
    return `${(num * 100).toFixed(1)}%`;
  }
  return String(val ?? 0);
}

function sanitizePdfText(str) {
  // Standard PDF WinAnsi fonts only support Latin-1 characters cleanly
  return String(str ?? '').replace(/[^\x20-\xFF]/g, ' ');
}

async function dataUrlToPngBytes(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width || 400;
      canvas.height = img.naturalHeight || img.height || 150;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(async (blob) => {
        if (!blob) return reject(new Error('Could not convert image to PNG'));
        const ab = await blob.arrayBuffer();
        resolve(new Uint8Array(ab));
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('Failed to decode embedded image'));
    img.src = dataUrl;
  });
}

async function embedDataUrlInPdf(pdfDoc, dataUrl) {
  if (!dataUrl) return null;
  if (dataUrl.startsWith('data:image/png')) {
    const res = await fetch(dataUrl);
    const bytes = new Uint8Array(await res.arrayBuffer());
    return pdfDoc.embedPng(bytes);
  }
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    const res = await fetch(dataUrl);
    const bytes = new Uint8Array(await res.arrayBuffer());
    return pdfDoc.embedJpg(bytes);
  }
  const pngBytes = await dataUrlToPngBytes(dataUrl);
  return pdfDoc.embedPng(pngBytes);
}

function pickPdfFont(fonts, fontName, bold = false) {
  const low = String(fontName || '').toLowerCase();
  if (low.includes('times') || low.includes('georgia')) {
    return bold ? fonts.timesBold : fonts.times;
  }
  if (low.includes('courier')) {
    return bold ? fonts.courierBold : fonts.courier;
  }
  return bold ? fonts.helveticaBold : fonts.helvetica;
}

/**
 * Loads all pages of an uploaded PDF file, renders crisp canvas previews via local bundled PDF.js worker,
 * and extracts readable text from every page so "Edit Text" works on uploaded PDFs too.
 */
export async function loadCustomPdfPages(file, canvasWidth = CUSTOM_CANVAS_WIDTH) {
  const arrayBuffer = await file.arrayBuffer();
  const pdfBytes = new Uint8Array(arrayBuffer);
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pageCount = pdfDoc.getPageCount();
  const pages = [];
  const extractedPageTexts = [];

  let pdfJsDoc = null;
  try {
    const pdfjs = await getLocalPdfJs();
    // Pass a copy of bytes because PDF.js may transfer the buffer to its worker
    const task = pdfjs.getDocument({
      data: new Uint8Array(pdfBytes),
      useSystemFonts: true,
    });
    pdfJsDoc = await task.promise;
  } catch (workerErr) {
    console.warn('PDF.js worker load failed, retrying without worker:', workerErr);
    try {
      const pdfjs = await getLocalPdfJs();
      const task = pdfjs.getDocument({
        data: new Uint8Array(pdfBytes),
        disableWorker: true,
        useSystemFonts: true,
      });
      pdfJsDoc = await task.promise;
    } catch (fallbackErr) {
      console.error('PDF.js fallback failed:', fallbackErr);
    }
  }

  for (let i = 0; i < pageCount; i++) {
    const page = pdfDoc.getPage(i);
    const { width, height } = page.getSize();
    const canvasHeight = Math.max(260, Math.round((height / Math.max(1, width)) * canvasWidth));

    let dataUrl = '';
    if (pdfJsDoc) {
      try {
        const jsPage = await pdfJsDoc.getPage(i + 1);
        const viewport = jsPage.getViewport({ scale: 1.6 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await jsPage.render({ canvasContext: ctx, viewport }).promise;
        dataUrl = canvas.toDataURL('image/jpeg', 0.92);

        try {
          const tc = await jsPage.getTextContent();
          const pageTxt = extractLinesFromTextContent(tc);
          if (pageTxt) {
            extractedPageTexts.push(pageCount > 1 ? `--- Page ${i + 1} ---\n${pageTxt}` : pageTxt);
          }
        } catch {
          // Scanned PDF without text layer — still renders cleanly as visual PDF!
        }
      } catch (renderErr) {
        console.warn(`PDF page ${i + 1} render error:`, renderErr);
      }
    }

    if (!dataUrl) {
      const canvas = document.createElement('canvas');
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#64748b';
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`PDF Page ${i + 1} (${file.name})`, canvas.width / 2, canvas.height / 2);
      dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    }

    pages.push({
      pageNumber: i + 1,
      width,
      height,
      canvasHeight,
      dataUrl,
    });
  }

  return {
    pdfBytes,
    pageCount,
    pages,
    extractedText: extractedPageTexts.join('\n\n'),
  };
}

/**
 * Loads an uploaded image file (PNG/JPG/WEBP) and returns dimensions & dataUrl.
 */
export async function loadCustomImageFile(file, canvasWidth = CUSTOM_CANVAS_WIDTH) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target.result;
      const img = new Image();
      img.onload = () => {
        const width = img.naturalWidth || img.width || 800;
        const height = img.naturalHeight || img.height || 1000;
        const canvasHeight = Math.max(260, Math.round((height / Math.max(1, width)) * canvasWidth));
        resolve({
          dataUrl,
          width,
          height,
          canvasHeight,
        });
      };
      img.onerror = () => reject(new Error('Could not read uploaded image file.'));
      img.src = dataUrl;
    };
    reader.onerror = () => reject(new Error('Failed to read uploaded image file.'));
    reader.readAsDataURL(file);
  });
}

async function drawElementsOnPdfPage({
  pdfDoc,
  pdfPage,
  fonts,
  elements,
  canvasWidth,
  canvasHeight,
}) {
  const { width: pdfW, height: pdfH } = pdfPage.getSize();
  const scaleX = pdfW / Math.max(1, canvasWidth);
  const scaleY = pdfH / Math.max(1, canvasHeight);

  for (const el of elements) {
    const x = (Number(el.x) || 0) * scaleX;
    const topY = (Number(el.y) || 0) * scaleY;
    const color = hexToRgbColor(el.color, [15, 23, 42]);
    const ptSize = Math.max(7, (Number(el.fontSize) || 14) * scaleY);

    switch (el.type) {
      case 'signature':
      case 'image': {
        if (!el.dataUrl) break;
        const embedded = await embedDataUrlInPdf(pdfDoc, el.dataUrl);
        if (!embedded) break;
        const boxW = (Number(el.width) || (el.type === 'signature' ? 170 : 110)) * scaleX;
        const boxH = (Number(el.height) || (el.type === 'signature' ? 55 : 110)) * scaleY;
        // Preserve aspect ratio inside box (matching CSS object-fit: contain)
        const aspect = embedded.width / Math.max(1, embedded.height);
        let drawW = boxW;
        let drawH = drawW / aspect;
        if (drawH > boxH) {
          drawH = boxH;
          drawW = drawH * aspect;
        }
        const offsetX = (boxW - drawW) / 2;
        const offsetY = (boxH - drawH) / 2;
        const y = pdfH - topY - boxH + offsetY;
        pdfPage.drawImage(embedded, {
          x: x + offsetX,
          y,
          width: drawW,
          height: drawH,
        });
        break;
      }

      case 'date': {
        const text = sanitizePdfText(`Date: ${el.text || ''}`);
        const font = pickPdfFont(fonts, el.font, true);
        pdfPage.drawText(text, {
          x: x + 4 * scaleX,
          y: pdfH - topY - ptSize * 1.15,
          size: ptSize,
          font,
          color,
        });
        break;
      }

      case 'text': {
        const lines = sanitizePdfText(el.text || '').split('\n');
        const font = pickPdfFont(fonts, el.font, false);
        lines.forEach((line, idx) => {
          pdfPage.drawText(line, {
            x: x + 4 * scaleX,
            y: pdfH - topY - ptSize * (1.15 + idx * 1.3),
            size: ptSize,
            font,
            color,
          });
        });
        break;
      }

      case 'numeric': {
        const formatted = sanitizePdfText(formatNumericDisplay(el.value ?? 0, el.format));
        const font = pickPdfFont(fonts, el.font, true);
        pdfPage.drawText(formatted, {
          x: x + 4 * scaleX,
          y: pdfH - topY - ptSize * 1.15,
          size: ptSize,
          font,
          color: hexToRgbColor(el.color, [217, 119, 6]),
        });
        break;
      }

      case 'checkbox': {
        const boxSize = 15 * scaleY;
        const boxY = pdfH - topY - boxSize - 3 * scaleY;
        pdfPage.drawRectangle({
          x: x + 3 * scaleX,
          y: boxY,
          width: boxSize,
          height: boxSize,
          borderColor: rgb(0.2, 0.25, 0.33),
          borderWidth: 1.2,
          color: el.checked ? rgb(0.145, 0.388, 0.922) : rgb(1, 1, 1),
        });
        if (el.checked) {
          const bx = x + 3 * scaleX;
          pdfPage.drawLine({
            start: { x: bx + boxSize * 0.22, y: boxY + boxSize * 0.5 },
            end: { x: bx + boxSize * 0.44, y: boxY + boxSize * 0.26 },
            thickness: 1.8,
            color: rgb(1, 1, 1),
          });
          pdfPage.drawLine({
            start: { x: bx + boxSize * 0.44, y: boxY + boxSize * 0.26 },
            end: { x: bx + boxSize * 0.8, y: boxY + boxSize * 0.76 },
            thickness: 1.8,
            color: rgb(1, 1, 1),
          });
        }
        const font = pickPdfFont(fonts, el.font, false);
        pdfPage.drawText(sanitizePdfText(el.label || 'Checkbox'), {
          x: x + 3 * scaleX + boxSize + 6 * scaleX,
          y: boxY + boxSize * 0.18,
          size: ptSize,
          font,
          color,
        });
        break;
      }

      case 'radio': {
        const r = 7.5 * scaleY;
        const cx = x + 3 * scaleX + r;
        const cy = pdfH - topY - r - 4 * scaleY;
        pdfPage.drawCircle({
          x: cx,
          y: cy,
          size: r,
          borderColor: rgb(0.2, 0.25, 0.33),
          borderWidth: 1.2,
          color: rgb(1, 1, 1),
        });
        if (el.checked) {
          pdfPage.drawCircle({
            x: cx,
            y: cy,
            size: r * 0.52,
            color: rgb(0.145, 0.388, 0.922),
          });
        }
        const font = pickPdfFont(fonts, el.font, false);
        pdfPage.drawText(sanitizePdfText(el.label || 'Option'), {
          x: cx + r + 6 * scaleX,
          y: cy - ptSize * 0.35,
          size: ptSize,
          font,
          color,
        });
        break;
      }

      case 'checkmark': {
        const sz = (Number(el.size) || 26) * scaleY;
        const baseY = pdfH - topY - sz;
        const markColor = hexToRgbColor(el.color, [22, 163, 74]);
        pdfPage.drawLine({
          start: { x: x + sz * 0.15, y: baseY + sz * 0.48 },
          end: { x: x + sz * 0.42, y: baseY + sz * 0.18 },
          thickness: Math.max(2, sz * 0.12),
          color: markColor,
        });
        pdfPage.drawLine({
          start: { x: x + sz * 0.42, y: baseY + sz * 0.18 },
          end: { x: x + sz * 0.88, y: baseY + sz * 0.82 },
          thickness: Math.max(2, sz * 0.12),
          color: markColor,
        });
        break;
      }

      case 'crossmark': {
        const sz = (Number(el.size) || 26) * scaleY;
        const baseY = pdfH - topY - sz;
        const markColor = hexToRgbColor(el.color, [220, 38, 38]);
        pdfPage.drawLine({
          start: { x: x + sz * 0.18, y: baseY + sz * 0.18 },
          end: { x: x + sz * 0.82, y: baseY + sz * 0.82 },
          thickness: Math.max(2, sz * 0.12),
          color: markColor,
        });
        pdfPage.drawLine({
          start: { x: x + sz * 0.82, y: baseY + sz * 0.18 },
          end: { x: x + sz * 0.18, y: baseY + sz * 0.82 },
          thickness: Math.max(2, sz * 0.12),
          color: markColor,
        });
        break;
      }
    }
  }
}

async function embedStandardFonts(pdfDoc) {
  return {
    helvetica: await pdfDoc.embedFont(StandardFonts.Helvetica),
    helveticaBold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
    times: await pdfDoc.embedFont(StandardFonts.TimesRoman),
    timesBold: await pdfDoc.embedFont(StandardFonts.TimesRomanBold),
    courier: await pdfDoc.embedFont(StandardFonts.Courier),
    courierBold: await pdfDoc.embedFont(StandardFonts.CourierBold),
  };
}

/**
 * Burns placed signatures & form elements directly onto the user's original PDF (all pages preserved).
 */
export async function exportSignedPdfFromPdf({
  pdfBytes,
  pages,
  elements,
  canvasWidth = CUSTOM_CANVAS_WIDTH,
  originalFileName = 'Document.pdf',
}) {
  const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const fonts = await embedStandardFonts(pdfDoc);
  const pdfPages = pdfDoc.getPages();

  for (let i = 0; i < pdfPages.length; i++) {
    const pageNum = i + 1;
    const pageEls = elements.filter((el) => (el.page || 1) === pageNum);
    if (!pageEls.length) continue;
    const pageMeta = pages[i] || { canvasHeight: Math.round((pdfPages[i].getSize().height / Math.max(1, pdfPages[i].getSize().width)) * canvasWidth) };
    await drawElementsOnPdfPage({
      pdfDoc,
      pdfPage: pdfPages[i],
      fonts,
      elements: pageEls,
      canvasWidth,
      canvasHeight: pageMeta.canvasHeight,
    });
  }

  const outBytes = await pdfDoc.save();
  const blob = new Blob([outBytes], { type: 'application/pdf' });
  const base = originalFileName.replace(/\.[^.]+$/, '');
  return {
    isClientExport: true,
    pdfBlobUrl: URL.createObjectURL(blob),
    previewUrl: URL.createObjectURL(blob),
    pdfName: `Signed_${base}.pdf`,
    pngBlobUrl: null,
    pngName: null,
  };
}

/**
 * Burns placed signatures & form elements onto an uploaded image and exports BOTH Signed PDF and Signed PNG.
 */
export async function exportSignedFromImage({
  imageInfo,
  elements,
  canvasWidth = CUSTOM_CANVAS_WIDTH,
  originalFileName = 'Document.png',
}) {
  // 1. Build Signed PDF via pdf-lib
  const pdfDoc = await PDFDocument.create();
  const fonts = await embedStandardFonts(pdfDoc);
  const pdfW = 595.28;
  const pdfH = Math.max(220, (imageInfo.height / Math.max(1, imageInfo.width)) * pdfW);
  const pdfPage = pdfDoc.addPage([pdfW, pdfH]);

  const bgEmbedded = await embedDataUrlInPdf(pdfDoc, imageInfo.dataUrl);
  if (bgEmbedded) {
    pdfPage.drawImage(bgEmbedded, { x: 0, y: 0, width: pdfW, height: pdfH });
  }

  await drawElementsOnPdfPage({
    pdfDoc,
    pdfPage,
    fonts,
    elements,
    canvasWidth,
    canvasHeight: imageInfo.canvasHeight,
  });

  const outPdfBytes = await pdfDoc.save();
  const pdfBlob = new Blob([outPdfBytes], { type: 'application/pdf' });

  // 2. Also render flattened Signed PNG image at crisp 2x scale
  const pngBlob = await renderSignedImageBlob(imageInfo, elements, canvasWidth);
  const base = originalFileName.replace(/\.[^.]+$/, '');
  const pdfUrl = URL.createObjectURL(pdfBlob);

  return {
    isClientExport: true,
    pdfBlobUrl: pdfUrl,
    previewUrl: pdfUrl,
    pdfName: `Signed_${base}.pdf`,
    pngBlobUrl: pngBlob ? URL.createObjectURL(pngBlob) : null,
    pngName: pngBlob ? `Signed_${base}.png` : null,
  };
}

async function loadHtmlImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function renderSignedImageBlob(imageInfo, elements, canvasWidth) {
  try {
    const scale = 2;
    const w = canvasWidth * scale;
    const h = imageInfo.canvasHeight * scale;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const bg = await loadHtmlImage(imageInfo.dataUrl);
    ctx.drawImage(bg, 0, 0, w, h);

    for (const el of elements) {
      const x = (Number(el.x) || 0) * scale;
      const y = (Number(el.y) || 0) * scale;
      const fSize = (Number(el.fontSize) || 14) * scale;
      const fontFamily = el.font || 'Segoe UI';

      if ((el.type === 'signature' || el.type === 'image') && el.dataUrl) {
        const img = await loadHtmlImage(el.dataUrl);
        const bw = (Number(el.width) || (el.type === 'signature' ? 170 : 110)) * scale;
        const bh = (Number(el.height) || (el.type === 'signature' ? 55 : 110)) * scale;
        const aspect = img.width / Math.max(1, img.height);
        let dw = bw;
        let dh = dw / aspect;
        if (dh > bh) {
          dh = bh;
          dw = dh * aspect;
        }
        ctx.drawImage(img, x + (bw - dw) / 2, y + (bh - dh) / 2, dw, dh);
      } else if (el.type === 'date') {
        ctx.font = `600 ${fSize}px '${fontFamily}', sans-serif`;
        ctx.fillStyle = el.color || '#0f172a';
        ctx.textBaseline = 'top';
        ctx.fillText(`Date: ${el.text || ''}`, x + 4 * scale, y + 4 * scale);
      } else if (el.type === 'text') {
        ctx.font = `500 ${fSize}px '${fontFamily}', sans-serif`;
        ctx.fillStyle = el.color || '#0f172a';
        ctx.textBaseline = 'top';
        ctx.fillText(el.text || '', x + 4 * scale, y + 4 * scale);
      } else if (el.type === 'numeric') {
        ctx.font = `700 ${fSize}px '${fontFamily}', sans-serif`;
        ctx.fillStyle = el.color || '#d97706';
        ctx.textBaseline = 'top';
        ctx.fillText(formatNumericDisplay(el.value ?? 0, el.format), x + 4 * scale, y + 4 * scale);
      } else if (el.type === 'checkbox') {
        const bs = 16 * scale;
        ctx.fillStyle = el.checked ? '#2563eb' : '#ffffff';
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.fillRect(x + 4 * scale, y + 4 * scale, bs, bs);
        ctx.strokeRect(x + 4 * scale, y + 4 * scale, bs, bs);
        if (el.checked) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x + 4 * scale + bs * 0.2, y + 4 * scale + bs * 0.52);
          ctx.lineTo(x + 4 * scale + bs * 0.44, y + 4 * scale + bs * 0.76);
          ctx.lineTo(x + 4 * scale + bs * 0.82, y + 4 * scale + bs * 0.24);
          ctx.stroke();
        }
        ctx.font = `500 ${fSize}px '${fontFamily}', sans-serif`;
        ctx.fillStyle = el.color || '#0f172a';
        ctx.textBaseline = 'top';
        ctx.fillText(el.label || 'Checkbox', x + bs + 10 * scale, y + 4 * scale);
      } else if (el.type === 'radio') {
        const r = 8 * scale;
        const cx = x + 4 * scale + r;
        const cy = y + 4 * scale + r;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.stroke();
        if (el.checked) {
          ctx.beginPath();
          ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
          ctx.fillStyle = '#2563eb';
          ctx.fill();
        }
        ctx.font = `500 ${fSize}px '${fontFamily}', sans-serif`;
        ctx.fillStyle = el.color || '#0f172a';
        ctx.textBaseline = 'top';
        ctx.fillText(el.label || 'Option', cx + r + 6 * scale, y + 4 * scale);
      } else if (el.type === 'checkmark' || el.type === 'crossmark') {
        const sz = (Number(el.size) || 26) * scale;
        ctx.font = `700 ${sz}px sans-serif`;
        ctx.fillStyle = el.color || (el.type === 'checkmark' ? '#16a34a' : '#dc2626');
        ctx.textBaseline = 'top';
        ctx.fillText(el.type === 'checkmark' ? '✔' : '✖', x, y);
      }
    }

    return await new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
  } catch (err) {
    console.warn('PNG flatten warning:', err);
    return null;
  }
}
