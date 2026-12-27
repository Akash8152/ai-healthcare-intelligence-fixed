import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ProjectFileMeta } from '../types';

export function AboutCodeView() {
  const [files, setFiles] = useState<ProjectFileMeta[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('app.py');
  const [fileContent, setFileContent] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/project-files')
      .then((r) => r.json())
      .then((j) => {
        const list: ProjectFileMeta[] = j.files || [];
        setFiles(list);
        if (list.length > 0 && !list.some((f) => f.path === 'app.py')) {
          setSelectedPath(list[0].path);
        }
      });
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    fetch(`/api/project-file?path=${encodeURIComponent(selectedPath)}`)
      .then((r) => r.json())
      .then((j) => setFileContent(j.content || ''));
  }, [selectedPath]);

  const handleCopy = () => {
    navigator.clipboard.writeText(fileContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">About Project & Python Source Code</h1>
          <p className="text-sm text-slate-500 mt-1">
            AI-Based Weather Forecasting, Disease Prediction and Healthcare Resource Management System
          </p>
        </div>
        <a
          href="/api/download-project"
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          Download Python Project (.zip)
        </a>
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2.5 text-sm text-slate-700">
          <h2 className="text-sm font-semibold text-slate-900">Official Synopsis Stack (Inside ZIP)</h2>
          <p>Python 3.11 · Streamlit frontend · Scikit-learn (`RandomForestClassifier` &amp; `RandomForestRegressor`) · Joblib model persistence</p>
          <p>Pandas &amp; NumPy preprocessing · Plotly &amp; Matplotlib charts · SQLite local database (7 tables, MySQL-ready schema) · Open-Meteo API · Jupyter Notebook</p>
          <p className="text-xs text-slate-500 pt-1">
            No JavaScript, React, or Node.js exists inside the downloadable `AI_Healthcare_Intelligence/` folder. This web portal provides an interactive browser preview and ZIP exporter.
          </p>
        </div>

        <div className="bg-slate-900 text-slate-100 rounded-xl p-5 space-y-2">
          <h2 className="text-sm font-semibold text-white">Local Windows / VS Code Commands</h2>
          <pre className="font-mono text-xs text-sky-300 leading-relaxed overflow-x-auto">{`pip install -r requirements.txt
python data/generate_sample_data.py
python ml_models/train_model.py
streamlit run app.py`}</pre>
          <p className="text-xs text-slate-400">Opens locally at http://localhost:8501</p>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[480px]">
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 overflow-y-auto max-h-[520px]">
          <div className="px-3.5 py-2.5 border-b border-slate-100 text-xs font-semibold text-slate-600">
            AI_Healthcare_Intelligence ({files.length} files)
          </div>
          <div className="divide-y divide-slate-50">
            {files.map((f) => (
              <button
                key={f.path}
                type="button"
                onClick={() => setSelectedPath(f.path)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                  selectedPath === f.path
                    ? 'bg-sky-50 text-sky-800 font-medium'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate font-mono">
                  <FileCode2 className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">{f.path}</span>
                </span>
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  {(f.size / 1024).toFixed(1)} KB
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-8 flex flex-col min-w-0">
          <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <span className="font-mono text-xs font-medium text-slate-700 truncate">{selectedPath}</span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="flex-1 p-4 font-mono text-xs text-slate-800 bg-white overflow-auto max-h-[470px] leading-relaxed">
            {fileContent}
          </pre>
        </div>
      </section>
    </div>
  );
}
