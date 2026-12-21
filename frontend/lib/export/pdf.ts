export interface PdfExportOptions {
  scale?: number;
  margin?: number;
  backgroundColor?: string;
}

const A4_WIDTH = 210;
const A4_HEIGHT = 297;

export async function exportElementToPDF(
  element: HTMLElement,
  filename: string,
  options: PdfExportOptions = {}
): Promise<void> {
  const scale = options.scale ?? 2;
  const margin = options.margin ?? 10;
  const backgroundColor = options.backgroundColor ?? "#ffffff";

  const { toPng } = await import("html-to-image");
  const { default: jsPDF } = await import("jspdf");

  const imageData = await toPng(element, {
    pixelRatio: scale,
    cacheBust: true,
    backgroundColor,
  });

  const img = new Image();
  img.src = imageData;
  await img.decode();

  const imgWidth = img.naturalWidth;
  const imgHeight = img.naturalHeight;
  if (!imgWidth || !imgHeight) {
    throw new Error("Captured element has no size");
  }

  const contentWidth = A4_WIDTH - margin * 2;
  const contentHeight = A4_HEIGHT - margin * 2;
  const pageImageHeight = (contentWidth * imgHeight) / imgWidth;

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  let heightLeft = pageImageHeight;
  let position = 0;

  pdf.addImage(imageData, "PNG", margin, margin + position, contentWidth, pageImageHeight, undefined, "FAST");
  heightLeft -= contentHeight;

  while (heightLeft > 0) {
    position -= contentHeight;
    pdf.addPage();
    pdf.addImage(imageData, "PNG", margin, margin + position, contentWidth, pageImageHeight, undefined, "FAST");
    heightLeft -= contentHeight;
  }

  pdf.save(filename);
}

export async function printSelector(selector: string, title?: string): Promise<void> {
  const target = document.querySelector<HTMLElement>(selector);
  if (!target) return;

  document.title = title || document.title;
  target.classList.add("print-isolated");
  try {
    window.print();
  } finally {
    target.classList.remove("print-isolated");
  }
}