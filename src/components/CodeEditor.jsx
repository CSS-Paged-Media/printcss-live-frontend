import { getPDFToken } from '../pdf-verification.mjs'
import DailyLimit from './DailyLimit'
import { useState, useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import Editor from '@monaco-editor/react'
import '../monaco'
import 'bootstrap-icons/font/bootstrap-icons.css'
import axios from 'axios'
// Load once with the editor. Opaque-origin preview frames cannot rely on the
// parent page's credentials when loading protected staging assets.
import previewCss from '../../public/assets/styles/interface.css?raw'
import pagedScript from '../../public/assets/scripts/paged.polyfill.js?raw'

const ErrorModal = ({ show, handleClose, error }) => {
    if (!show) return null;

    return (
      <div className="fixed inset-0 bg-black/50 flex justify-center items-center">
          <div className="bg-white p-4 rounded shadow-md w-1/3">
            <h2 className="text-lg font-bold text-red-600">Error {error.status}</h2>
            <p>{error.message}</p>
            {error.data && <p className="text-sm text-gray-600 max-h-80 overflow-auto">Response: {error.data}</p>}
            <div className="mt-4 flex justify-end">
              <button onClick={handleClose} className="px-4 py-2 bg-red-500 text-white rounded">Close</button>
            </div>
          </div>
        </div>
    );
};

const CodeEditor = () => {
  const location = useLocation();
  const { 
    htmlFromTemplate = '', 
    cssFromTemplate = '', 
    javascriptFromTemplate = '' } = location.state || {
      htmlFromTemplate: '<div class="break"></div>\n<span class="head">\n\t<b>Max Mustermann</b>\n\t<br />\n\ta fancy and long title\n</span>\n<br />\nmax.mustermann@example.com\n<br />\nMobile +49 123 4567 8901\n<br />\nwww.example.com\n<br />\n<span class="foot">\n\tExample Company\n\t<br />\n\tBusystreet 5 &middot; 00001 Gotham\n</span>',
      cssFromTemplate: '@page{\n\tsize:3.5in 2in;\n\tmarks:crop;\n\tbleed:0.125in;\n\tmargin:0.25in;\n} \n\n@page:first{\n\tbackground:rgb(188, 11, 6);\n\tbackground-image:url(https://css-paged-media.github.io/html2pdf-tool-comparison/assets/img/html2pdf.guru.png);\n\tbackground-position: center;\n\tbackground-repeat: no-repeat;\n\tmargin:0;\n}\n\nbody{\n\tfont-size:10pt;\n\tline-height: 1.1;\n}\n\nb{\n\tcolor:rgb(188, 11, 6);\n\tfont-size:1.5rem;\n}\n\n.head{\n\tdisplay:inline-block;\n\tmargin-bottom: .5rem;\n}\n\n.foot{\n\tdisplay:inline-block;\n\tmargin-top: .75rem;\n\tborder-left:.25rem solid rgb(188, 11, 6);\n\tpadding-left:.5rem;\n}\n\n.break{\n\tpage-break-after: always;\n\tbreak-after: always;\n}',
      javascriptFromTemplate: '/* \n\tPut your JavaScript here!\n\n\tBut be aware that not all rendering tools \n\tare supporting JavaScript. \n*/'
    };

  const [html, setHtml] = useState(htmlFromTemplate);
  const [css, setCss] = useState(cssFromTemplate);
  const [js, setJs] = useState(javascriptFromTemplate);
  const previewRef = useRef(null);
  const [activeTab, setActiveTab] = useState('html');
  const [activeRenderingTab, setActiveRenderingTab] = useState('preview');
  const [isLoading, setIsLoading] = useState(false);
  const [incomplete, setIncomplete] = useState(false);
  const [pdfUrl, setPdfUrl] = useState(null);
  const [tools, setTools] = useState([]);
  const [selectedTool, setSelectedTool] = useState('weasyprint');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorDetails, setErrorDetails] = useState({ status: '', message: '', data: '' });
  
  const backendUrl = (import.meta.env.VITE_PRINTCSS_BACKEND_URL || '/api').replace(/\/$/, '');
  const rendering = useRef(false);
  const challenge = useRef(null);
  const verification = useRef(null);
  const [verifying, setVerifying] = useState(false);
  const [daily, setDaily] = useState(null);

  useEffect(() => () => verification.current?.abort(), []);
  useEffect(() => {
    if (!daily) return;
    const timer = setTimeout(() => setDaily(null), Math.max(0, daily.reset - Date.now()));
    return () => clearTimeout(timer);
  }, [daily]);

  useEffect(() => {
    if (activeRenderingTab !== 'pdf' || tools.length) return;
    const controller = new AbortController();
    axios.get(backendUrl + '/supported_tools', { signal: controller.signal })
      .then(({ data }) => { if (Array.isArray(data)) setTools(data); })
      .catch(() => { /* Keep the default renderer available while offline. */ });
    return () => controller.abort();
  }, [activeRenderingTab, backendUrl, tools.length]);

  useEffect(() => () => { if (pdfUrl) URL.revokeObjectURL(pdfUrl); }, [pdfUrl]);

  useEffect(() => {
    if (activeRenderingTab !== 'preview') return;
    const timer = setTimeout(updatePreview, 120);
    return () => clearTimeout(timer);
  }, [html, css, js, isFullscreen, activeRenderingTab]);

  useEffect(() => {
    // Only reload when tool changes, not when switching tabs
    if (activeRenderingTab === 'pdf' && pdfUrl) {
      generatePdf();
    }
  }, [selectedTool]);

  const reload = () => {
    if (activeRenderingTab === 'pdf') {
        generatePdf();
    } else {
        updatePreview();
    }
  };

  const previewVersion = useRef(0);
  const updatePreview = async () => {
    const version = ++previewVersion.current;
    if (!previewRef.current) return;
    let markup = html;
    if (html.includes('catalogue/')) {
      try {
        const { embedPhotos } = await import('../cataloguePhotos.js');
        markup = embedPhotos(html);
      } catch {
        if (version !== previewVersion.current) return;
        setErrorDetails({ status: 'loading photos', message: 'Reload the page to retry the catalogue photos.' });
        setShowErrorModal(true);
        return;
      }
    }
    if (!previewRef.current || version !== previewVersion.current) return;
    // Keep imported HTML and JavaScript separate from the editor and its API.
    previewRef.current.srcdoc = `<!doctype html>
      <html><head>
        <style data-pagedjs-ignore>${previewCss}</style>
        <style>${css}</style>
      </head><body>
        ${markup}
        <script>${js}</script>
        <script>${pagedScript}</script>
      </body></html>`;
  };

  const generatePdf = async () => {
    if (rendering.current || daily) return;
    rendering.current = true;
    const inputHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <style>${css}</style>
        </head>
        <body>
          ${html}
          <script>${js}</script>
        </body>
      </html>
    `;
    
    try {
      const headers = {};
      if (window.location.hostname === 'printcss.live' && backendUrl === '/api') {
        setVerifying(true);
        verification.current = new AbortController();
        headers['X-PrintCSS-Token'] = await getPDFToken(challenge.current, verification.current.signal);
        setVerifying(false);
      }
      setIsLoading(true);
      const formData = new FormData();
      const blob = new Blob([inputHtml], { type: 'text/html' });
      const file = new File([blob], 'index.html', { type: 'text/html' });

      formData.append('input_file', file);
      formData.append('tool', selectedTool);

      const response = await axios.post(`${backendUrl}/generate_pdf`, formData, {
        headers,
        responseType: 'blob',
        timeout: 105000,
      });

      if (response.status !== 200 || response.data.type !== 'application/pdf') {
        throw new Error(`Error: ${response.status} - ${response.statusText}`);
      }

      const pdfBlob = new Blob([response.data], { type: 'application/pdf' });
      const pdfUrl = URL.createObjectURL(pdfBlob);
      setIncomplete(response.headers['x-printcss-assets'] === 'incomplete');
      setPdfUrl(pdfUrl);
    } catch (error) {
      if (verification.current?.signal.aborted) return;
      const response = error.response;
      if (response?.status === 429 && response.headers['x-printcss-limit'] === 'daily') {
        const wait = Number(response.headers['retry-after']);
        const reset = Date.now() + 1000 * (wait > 0 && wait <= 86400 ? wait : 60);
        setDaily({reset, email: response.headers['x-printcss-contact']});
        setIncomplete(false);
        return;
      }
      setShowErrorModal(true);
      setErrorDetails({
        status: error.response?.status || 'Unknown',
        message: error.message,
        data: error.response?.data instanceof Blob ? (await error.response.data.text()).slice(0, 400) : '',
      });
      console.error('Error generating PDF:', error);
    } finally {
      verification.current = null;
      setVerifying(false);
      rendering.current = false;
      setIsLoading(false);
    }
  };

  const toggleFullscreen = () => {
    setIsFullscreen(!isFullscreen);
  };

  const handleErrorModalClose = () => {
    setShowErrorModal(false);
  };

  const downloadJson = () => {
    const data = { html, css, js };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'printcss_saved_code.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const importJson = (event) => {
    const file = event.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const data = JSON.parse(e.target.result);
          setHtml(data.html || '');
          setCss(data.css || '');
          setJs(data.js || '');
        } catch (error) {
          console.error('Error parsing JSON:', error);
        }
      };
      reader.readAsText(file);
    }
  };

  const renderEditor = (type, value, setValue) => (
    <div className={`flex-1 min-h-0 ${activeTab !== type ? 'hidden' : ''}`}>
      <Editor
        height="100%"
        defaultLanguage={type}
        value={value}
        onChange={setValue}
        theme="vs-dark"
        options={{ minimap: { enabled: false } }}
      />
    </div>
  );

  const editorSection = (
    <div className={`flex flex-col ${isFullscreen ? 'fixed inset-0 z-50 bg-gray-800' : 'min-h-0 min-w-0 h-1/2 lg:h-full w-full lg:w-1/2'}`}>
      <div className="flex flex-wrap bg-gray-700 items-center max-lg:text-sm">
        {['html', 'css', 'javascript'].map(tab => (
          <button
            key={tab}
            className={`px-2 lg:px-4 py-2 ${activeTab === tab ? 'bg-gray-600' : 'bg-gray-700'} text-white`}
            onClick={() => setActiveTab(tab)}
          >
            {tab.toUpperCase()}
          </button>
        ))}
        <div className="ml-auto flex items-center">
          <button 
            onClick={downloadJson} 
            className="p-2"
            title="Download JSON"
          >
            <i className="bi bi-download"></i>
          </button>
          <label className="p-2 cursor-pointer" title="Import JSON">
            <input
              type="file"
              accept=".json"
              onChange={importJson}
              style={{ display: 'none' }}
            />
            <i className="bi bi-upload"></i>
          </label>
          <button 
            onClick={toggleFullscreen} 
            className="p-2"
            title="Toggle Fullscreen"
          >
            <i className={`bi ${isFullscreen ? 'bi-fullscreen-exit' : 'bi-fullscreen'}`}></i>
          </button>
        </div>
      </div>
      {renderEditor('html', html, setHtml)}
      {renderEditor('css', css, setCss)}
      {renderEditor('javascript', js, setJs)}
    </div>
  );

  return (
    <div className="flex flex-col h-[calc(100dvh-60px)] min-h-[540px] bg-gray-800 text-white">
      <div className="flex-1 flex min-h-0 flex-col lg:flex-row">
        {editorSection}
        {!isFullscreen && (
          <div className="min-h-0 min-w-0 h-1/2 lg:h-full w-full lg:w-1/2 flex flex-col">
            <div className="flex flex-wrap bg-gray-700 items-center justify-between px-2 max-lg:text-sm">
              <div>          
                <button
                    key="preview"
                    className={`px-2 lg:px-4 py-2 ${activeRenderingTab === 'preview' ? 'bg-gray-600' : 'bg-gray-700'} text-white`}
                    onClick={() => setActiveRenderingTab('preview')}
                >
                    Preview
                </button>
                <button
                    key="pdf"
                    className={`px-2 lg:px-4 py-2 ${activeRenderingTab === 'pdf' ? 'bg-gray-600' : 'bg-gray-700'} text-white`}
                    onClick={() => setActiveRenderingTab('pdf')}
                >
                    PDF
                </button>
                {activeRenderingTab === 'pdf' && tools.length > 0 && (
                    <select
                    disabled={isLoading || verifying || !!daily}
                    aria-label="PDF renderer"
                    value={selectedTool}
                    onChange={(e) => setSelectedTool(e.target.value)}
                    className="ml-2 p-1 bg-gray-600 text-white rounded"
                    >
                    {tools.map(tool => (
                        <option key={tool} value={tool}>
                        {tool}
                        </option>
                    ))}
                    </select>
                )}
              </div>
              <button className="reload p-1" disabled={isLoading || verifying || (activeRenderingTab === 'pdf' && !!daily)} onClick={reload}>
                <i className="bi bi-arrow-clockwise"></i> Reload
              </button>
            </div>
            {activeRenderingTab === 'pdf' && incomplete && !isLoading && (
              <p role="status" className="bg-amber-100 px-4 py-2 text-sm text-amber-950">
                Some external assets were blocked or unavailable. Embed them in your document and reload the PDF.
              </p>
            )}
            {activeRenderingTab === 'preview' && (
              <p className="px-3 pt-2 text-xs text-gray-200">
                Preview runs scripts and can load external content. Use trusted examples only.{' '}
                <a className="underline" href="/privacy" target="_blank" rel="noopener noreferrer">Privacy</a>
              </p>
            )}
            <div className="flex-1 min-h-0 p-2 lg:p-4">
              {activeRenderingTab === 'preview' && (
                <iframe
                  sandbox="allow-scripts"
                  ref={previewRef}
                  title="preview"
                  className="w-full h-full bg-white border-none"
                />
              )}
              {activeRenderingTab === 'pdf' && (
                <>
                    {daily ? (
                        <DailyLimit {...daily} onPreview={() => setActiveRenderingTab('preview')} />
                    ) : isLoading ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-800/50">
                            <div className="animate-spin rounded-full h-32 w-32 border-t-2 border-b-2 border-white mb-4"></div>
                            <p className="text-white text-xl font-semibold">Rendering PDF...</p>
                        </div>
                    ) : pdfUrl ? (
                        <iframe
                            src={pdfUrl}
                            title="pdf-viewer"
                            className="w-full h-full bg-white border-none"
                        />
                    ) : (
                        <div className="flex flex-col items-center justify-center gap-3 h-full overflow-y-auto">
                            {backendUrl === '/api' && (
                              <p className="max-w-sm text-center text-sm text-gray-300">
                                Generating a PDF sends your HTML, CSS and JavaScript to the server. Use sample data. Only approved external images, fonts and stylesheets can load.{' '}
                                <a className="underline" href="/privacy" target="_blank" rel="noopener noreferrer">How PDFs are processed</a>
                              </p>
                            )}
                            <button
                                onClick={generatePdf}
                                className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg"
                            >
                                Generate PDF
                            </button>
                        </div>
                    )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
      <div hidden={!verifying} className={verifying ? 'fixed inset-0 z-50 flex items-center justify-center bg-black/60' : 'hidden'}>
        <div role="dialog" aria-modal="true" aria-label="Verify PDF request" className="bg-gray-800 w-full max-w-sm p-4 text-center rounded-lg">
          <p role="status">Verifying PDF request…</p>
          <div className="my-3" ref={challenge} />
          <button type="button" className="underline" onClick={() => verification.current?.abort()}>Cancel</button>
        </div>
      </div>
      <ErrorModal show={showErrorModal} handleClose={handleErrorModalClose} error={errorDetails} />
    </div>
  )
}

export default CodeEditor
