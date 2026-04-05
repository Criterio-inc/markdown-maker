// ============================================================
// Markdown Converter - Client-side file to markdown converter
// ============================================================

// --- PDF.js setup ---
let pdfjsLib = null;
try {
  pdfjsLib = await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.min.mjs');
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.4.168/pdf.worker.min.mjs';
} catch (e) {
  console.warn('PDF.js failed to load. PDF support disabled.', e);
}

// --- Quill Editor Setup ---
const quill = new Quill('#editor', {
  theme: 'snow',
  modules: {
    toolbar: [
      ['bold', 'italic', 'strike', 'code'],
      [{ header: 1 }, { header: 2 }, { header: 3 }],
      [{ list: 'ordered' }, { list: 'bullet' }],
      ['blockquote', 'code-block'],
      ['link'],
    ],
  },
  placeholder: 'Type or paste content here...',
});

// --- DOM References ---
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const btnConvertCopy = document.getElementById('btn-convert-copy');
const btnSaveMd = document.getElementById('btn-save-md');
const btnConvertShare = document.getElementById('btn-convert-share');
const toast = document.getElementById('toast');
const shareModal = document.getElementById('share-modal');
const sharePreview = document.getElementById('share-preview');
const shareCopyBtn = document.getElementById('share-copy-btn');
const shareDownloadBtn = document.getElementById('share-download-btn');
const shareCloseBtn = document.getElementById('share-close-btn');

// ============================================================
// Drag & Drop
// ============================================================
dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', () => {
  dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) handleFile(file);
});

dropZone.addEventListener('click', (e) => {
  if (e.target.closest('.open-file-btn')) return;
  fileInput.click();
});

fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  if (file) handleFile(file);
  fileInput.value = '';
});

// ============================================================
// File Handling
// ============================================================
async function handleFile(file) {
  const ext = getExtension(file.name);
  const supported = ['txt', 'md', 'rtf', 'rtfd', 'docx', 'pptx', 'pdf'];

  if (!supported.includes(ext)) {
    showToast('Unsupported file format: .' + ext);
    return;
  }

  showToast('Converting ' + file.name + '...');
  showFileLoaded(file.name);

  try {
    let html = '';
    switch (ext) {
      case 'txt':
        html = await convertTxt(file);
        break;
      case 'md':
        html = await convertMd(file);
        break;
      case 'rtf':
      case 'rtfd':
        html = await convertRtf(file);
        break;
      case 'docx':
        html = await convertDocx(file);
        break;
      case 'pptx':
        html = await convertPptx(file);
        break;
      case 'pdf':
        html = await convertPdf(file);
        break;
    }

    // Insert HTML into Quill editor
    quill.root.innerHTML = html;
    showToast('Converted successfully!');
  } catch (err) {
    console.error('Conversion error:', err);
    showToast('Error converting file: ' + err.message);
  }
}

function getExtension(filename) {
  return filename.split('.').pop().toLowerCase();
}

function showFileLoaded(name) {
  dropZone.classList.add('file-loaded');
  let info = dropZone.querySelector('.file-loaded-info');
  if (!info) {
    info = document.createElement('div');
    info.className = 'file-loaded-info';
    dropZone.appendChild(info);
  }
  info.textContent = '✓ ' + name;
}

// ============================================================
// Converters
// ============================================================

// --- TXT ---
async function convertTxt(file) {
  const text = await file.text();
  return escapeHtml(text).replace(/\n/g, '<br>');
}

// --- Markdown ---
async function convertMd(file) {
  const text = await file.text();
  return markdownToHtml(text);
}

// Simple markdown to HTML converter
function markdownToHtml(md) {
  let html = md;

  // Code blocks (``` ... ```)
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    return '<pre><code>' + escapeHtml(code.trim()) + '</code></pre>';
  });

  // Inline code
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

  // Headers
  html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
  html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
  html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');

  // Bold and italic
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

  // Strikethrough
  html = html.replace(/~~(.+?)~~/g, '<s>$1</s>');

  // Links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

  // Blockquotes
  html = html.replace(/^> (.+)$/gm, '<blockquote>$1</blockquote>');

  // Unordered lists
  html = html.replace(/^[\-\*] (.+)$/gm, '<li>$1</li>');
  html = html.replace(/((<li>.*<\/li>\n?)+)/g, '<ul>$1</ul>');

  // Ordered lists
  html = html.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');

  // Horizontal rules
  html = html.replace(/^---$/gm, '<hr>');

  // Paragraphs - wrap remaining text lines
  html = html.replace(/^(?!<[a-z])(.*\S.*)$/gm, '<p>$1</p>');

  // Clean up double line breaks
  html = html.replace(/\n{2,}/g, '');
  html = html.replace(/\n/g, '');

  return html;
}

// --- RTF ---
async function convertRtf(file) {
  const text = await file.text();
  return rtfToHtml(text);
}

function rtfToHtml(rtf) {
  // Strip RTF control words and extract plain text, preserving basic formatting
  let result = '';
  let bold = false;
  let italic = false;
  let i = 0;

  // Remove header info
  const bodyStart = rtf.indexOf('\\pard');
  const content = bodyStart >= 0 ? rtf.substring(bodyStart) : rtf;

  const parts = [];
  let currentText = '';

  for (i = 0; i < content.length; i++) {
    const ch = content[i];

    if (ch === '\\') {
      // Read control word
      let word = '';
      i++;
      while (i < content.length && /[a-zA-Z]/.test(content[i])) {
        word += content[i];
        i++;
      }
      // Skip optional numeric parameter
      let param = '';
      while (i < content.length && /[\d-]/.test(content[i])) {
        param += content[i];
        i++;
      }
      // Space delimiter
      if (i < content.length && content[i] === ' ') {
        // consumed
      } else {
        i--;
      }

      switch (word) {
        case 'b':
          if (currentText) { parts.push({ text: currentText, bold, italic }); currentText = ''; }
          bold = param !== '0';
          break;
        case 'i':
          if (currentText) { parts.push({ text: currentText, bold, italic }); currentText = ''; }
          italic = param !== '0';
          break;
        case 'par':
        case 'line':
          currentText += '\n';
          break;
        case 'tab':
          currentText += '\t';
          break;
        case 'lquote':
        case 'rquote':
          currentText += "'";
          break;
        case 'ldblquote':
        case 'rdblquote':
          currentText += '"';
          break;
        case 'endash':
          currentText += '–';
          break;
        case 'emdash':
          currentText += '—';
          break;
      }
    } else if (ch === '{' || ch === '}') {
      // skip grouping
    } else {
      currentText += ch;
    }
  }

  if (currentText) {
    parts.push({ text: currentText, bold, italic });
  }

  // Build HTML from parts
  for (const part of parts) {
    let html = escapeHtml(part.text);
    html = html.replace(/\n/g, '<br>');
    if (part.bold) html = '<strong>' + html + '</strong>';
    if (part.italic) html = '<em>' + html + '</em>';
    result += html;
  }

  return result || '<p>(Could not extract text from RTF)</p>';
}

// --- DOCX (using mammoth.js) ---
async function convertDocx(file) {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer });
  if (result.messages.length > 0) {
    console.warn('Mammoth warnings:', result.messages);
  }
  return result.value;
}

// --- PPTX (using JSZip) ---
async function convertPptx(file) {
  const arrayBuffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);

  const slides = [];
  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)/)[1]);
      const numB = parseInt(b.match(/slide(\d+)/)[1]);
      return numA - numB;
    });

  for (const slidePath of slideFiles) {
    const xml = await zip.file(slidePath).async('string');
    const slideNum = slidePath.match(/slide(\d+)/)[1];
    const texts = extractTextsFromXml(xml);
    if (texts.length > 0) {
      slides.push('<h2>Slide ' + slideNum + '</h2>' + texts.map((t) => '<p>' + escapeHtml(t) + '</p>').join(''));
    }
  }

  return slides.join('') || '<p>(No text content found in presentation)</p>';
}

function extractTextsFromXml(xml) {
  const texts = [];
  // Match all <a:t> text elements
  const regex = /<a:t[^>]*>([\s\S]*?)<\/a:t>/g;
  let match;

  // Group text by paragraph (<a:p>)
  const paragraphs = xml.split(/<\/a:p>/);
  for (const para of paragraphs) {
    const paraTexts = [];
    const tRegex = /<a:t[^>]*>([\s\S]*?)<\/a:t>/g;
    let tMatch;
    while ((tMatch = tRegex.exec(para)) !== null) {
      paraTexts.push(tMatch[1]);
    }
    const combined = paraTexts.join('').trim();
    if (combined) {
      texts.push(combined);
    }
  }

  return texts;
}

// --- PDF (using pdf.js) ---
async function convertPdf(file) {
  if (!pdfjsLib) {
    return '<p>PDF support is not available. Could not load PDF.js library.</p>';
  }

  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pages = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const lines = [];
    let lastY = null;

    for (const item of textContent.items) {
      if (lastY !== null && Math.abs(item.transform[5] - lastY) > 5) {
        lines.push('\n');
      }
      lines.push(item.str);
      lastY = item.transform[5];
    }

    const pageText = lines.join('').trim();
    if (pageText) {
      if (pdf.numPages > 1) {
        pages.push('<h2>Page ' + i + '</h2><p>' + escapeHtml(pageText).replace(/\n/g, '<br>') + '</p>');
      } else {
        pages.push('<p>' + escapeHtml(pageText).replace(/\n/g, '<br>') + '</p>');
      }
    }
  }

  return pages.join('') || '<p>(No text content found in PDF)</p>';
}

// ============================================================
// HTML to Markdown Converter
// ============================================================
function htmlToMarkdown(html) {
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = html;
  return nodeToMarkdown(tempDiv).trim();
}

function nodeToMarkdown(node) {
  let md = '';

  for (const child of node.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      md += child.textContent;
      continue;
    }

    if (child.nodeType !== Node.ELEMENT_NODE) continue;

    const tag = child.tagName.toLowerCase();
    const inner = nodeToMarkdown(child);

    switch (tag) {
      case 'h1':
        md += '# ' + inner.trim() + '\n\n';
        break;
      case 'h2':
        md += '## ' + inner.trim() + '\n\n';
        break;
      case 'h3':
        md += '### ' + inner.trim() + '\n\n';
        break;
      case 'h4':
        md += '#### ' + inner.trim() + '\n\n';
        break;
      case 'h5':
        md += '##### ' + inner.trim() + '\n\n';
        break;
      case 'h6':
        md += '###### ' + inner.trim() + '\n\n';
        break;
      case 'strong':
      case 'b':
        md += '**' + inner + '**';
        break;
      case 'em':
      case 'i':
        md += '*' + inner + '*';
        break;
      case 's':
      case 'strike':
      case 'del':
        md += '~~' + inner + '~~';
        break;
      case 'code':
        md += '`' + inner + '`';
        break;
      case 'pre':
        md += '\n```\n' + child.textContent.trim() + '\n```\n\n';
        break;
      case 'blockquote':
        md += inner.trim().split('\n').map((l) => '> ' + l).join('\n') + '\n\n';
        break;
      case 'a':
        md += '[' + inner + '](' + (child.getAttribute('href') || '') + ')';
        break;
      case 'ul':
        md += convertList(child, 'ul') + '\n';
        break;
      case 'ol':
        md += convertList(child, 'ol') + '\n';
        break;
      case 'li':
        md += inner;
        break;
      case 'p':
        md += inner.trim() + '\n\n';
        break;
      case 'br':
        md += '\n';
        break;
      case 'hr':
        md += '---\n\n';
        break;
      case 'img':
        md += '![' + (child.getAttribute('alt') || '') + '](' + (child.getAttribute('src') || '') + ')';
        break;
      default:
        md += inner;
    }
  }

  return md;
}

function convertList(listNode, type) {
  let md = '';
  let index = 1;

  for (const child of listNode.children) {
    if (child.tagName.toLowerCase() === 'li') {
      const prefix = type === 'ol' ? index + '. ' : '- ';
      const inner = nodeToMarkdown(child).trim();
      md += prefix + inner + '\n';
      index++;
    }
  }

  return md;
}

// ============================================================
// Export Functions
// ============================================================
function getMarkdown() {
  const html = quill.root.innerHTML;
  if (!html || html === '<p><br></p>') {
    showToast('Nothing to convert — editor is empty');
    return null;
  }
  return htmlToMarkdown(html);
}

btnConvertCopy.addEventListener('click', async () => {
  const md = getMarkdown();
  if (!md) return;

  try {
    await navigator.clipboard.writeText(md);
    showToast('Markdown copied to clipboard!');
  } catch {
    // Fallback
    fallbackCopy(md);
    showToast('Markdown copied to clipboard!');
  }
});

btnSaveMd.addEventListener('click', () => {
  const md = getMarkdown();
  if (!md) return;
  downloadFile(md, 'converted.md', 'text/markdown');
  showToast('File saved!');
});

btnConvertShare.addEventListener('click', () => {
  const md = getMarkdown();
  if (!md) return;

  sharePreview.value = md;
  shareModal.hidden = false;
});

shareCopyBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(sharePreview.value);
    showToast('Copied to clipboard!');
  } catch {
    fallbackCopy(sharePreview.value);
    showToast('Copied to clipboard!');
  }
});

shareDownloadBtn.addEventListener('click', () => {
  downloadFile(sharePreview.value, 'converted.md', 'text/markdown');
  showToast('File saved!');
});

shareCloseBtn.addEventListener('click', () => {
  shareModal.hidden = true;
});

shareModal.addEventListener('click', (e) => {
  if (e.target === shareModal) shareModal.hidden = true;
});

// ============================================================
// Utilities
// ============================================================
function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  toast.classList.add('show');
  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => { toast.hidden = true; }, 300);
  }, 2500);
}

function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}
