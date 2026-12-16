'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpRight,
  Copy,
  FileArchive,
  FileSpreadsheet,
  FileStack,
  FileText,
  Image,
  Paperclip,
  Search,
} from 'lucide-react';
import type {
  Artifact,
  Asset,
  DocumentRecord,
  FilePreview,
  Project,
} from '../../../packages/core-schema-and-agent-bridge/types';
import { ForgeGlideSelect, ForgeRubberSegment, ForgeSpecularButton } from './forge';
import { assetApi, Blank, copyText, desktop, docApi, formatSize, message, request } from './kit';

export type AssetSelection = { asset: Asset; owner: string };
const accept = '.svg,.png,.jpg,.jpeg,.webp,.csv,.docx,.xlsx,.pptx,.pdf';
const ext = (asset: Asset) => asset.file.split('.').at(-1)?.toUpperCase() || 'FILE';

function AssetIcon({ asset, size = 18 }: { asset: Asset; size?: number }) {
  const Icon = asset.type.startsWith('image/')
    ? Image
    : /spreadsheet|csv/.test(asset.type)
      ? FileSpreadsheet
      : /presentation/.test(asset.type)
        ? FileArchive
        : FileText;
  return <Icon size={size} />;
}

export function FileView({
  project,
  artifacts,
  activeArtifact,
  selected,
  onSelect,
  onJump,
  onSaved,
  onNotify,
  onCreate,
}: {
  project: Project;
  artifacts: Artifact[];
  activeArtifact: string;
  selected: AssetSelection | null;
  onSelect: (file: AssetSelection) => void;
  onJump: (target: string) => void;
  onSaved: (d: DocumentRecord) => void;
  onNotify: (text: string) => void;
  onCreate: () => void;
}) {
  const attachments = artifacts.flatMap((a) => (a.assets || []).map((asset) => ({ asset, owner: a.id })));
  const file =
    (selected && attachments.find((a) => a.asset.file === selected.asset.file && a.owner === selected.owner)) ||
    attachments[0];
  const [preview, setPreview] = useState<FilePreview | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fileMode, setFileMode] = useState<'text' | 'page'>('text');
  const [renderError, setRenderError] = useState(false);
  const [filter, setFilter] = useState('');
  const [dest, setDest] = useState(activeArtifact);
  const input = useRef<HTMLInputElement>(null);
  const owner = artifacts.find((a) => a.id === dest) || artifacts.find((a) => a.id === activeArtifact) || artifacts[0];
  const url = file ? assetApi(project.id, file.asset) : '';

  useEffect(() => {
    if (!url) {
      const raf = requestAnimationFrame(() => setPreview(null));
      return () => cancelAnimationFrame(raf);
    }
    const controller = new AbortController();
    const raf = requestAnimationFrame(() => {
      setPreview(null);
      setError('');
      setFileMode('text');
      setRenderError(false);
      setLoading(true);
    });
    request<FilePreview>(url, { signal: controller.signal })
      .then(setPreview)
      .catch((e) => {
        if (!controller.signal.aborted) setError(message(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      cancelAnimationFrame(raf);
      controller.abort();
    };
  }, [url]);

  async function attach(targetFile: File | null, native = false) {
    if (!owner || pending) return;
    setPending(true);
    setError('');
    try {
      const fresh = await request<DocumentRecord>(docApi(project.id, owner.id));
      let next: { asset: Asset; document: DocumentRecord } | null;
      const checked = { expectedRevision: fresh.meta.revision, expectedEtag: fresh.etag };
      const bridge = desktop();
      if (native && bridge) {
        next = await bridge.attach({ projectId: project.id, artifactId: owner.id, ...checked });
      } else if (targetFile) {
        if (!targetFile.size || targetFile.size > 12 * 1024 * 1024) {
          throw Error('Choose a file between 1 byte and 12 MiB.');
        }
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(Error('Could not read file.'));
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.readAsDataURL(targetFile);
        });
        next = await request<{ asset: Asset; document: DocumentRecord }>(`${docApi(project.id, owner.id)}/attachments`, {
          method: 'POST',
          data: { ...checked, name: targetFile.name, base64, actor: 'Workspace' },
        });
      } else {
        return;
      }
      if (next) {
        onSaved(next.document);
        onSelect({ asset: next.asset, owner: owner.id });
        onNotify(`Attached ${next.asset.name}`);
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="view-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            <FileStack size={15} /> PROJECT WORKSPACE
          </span>
          <h1>Project files</h1>
          <p>Visuals and office documents linked to artifacts, without leaving your workspace.</p>
        </div>
        <div className="row-actions">
          {owner ? (
            <div style={{ width: 210 }}>
              <ForgeGlideSelect
                ariaLabel="Attachment target"
                value={owner.id}
                onChange={setDest}
                options={artifacts.map((a) => ({ value: a.id, label: a.title }))}
              />
            </div>
          ) : null}
          <input
            hidden
            type="file"
            ref={input}
            accept={accept}
            onChange={(e) => {
              void attach(e.target.files?.[0] || null);
              e.target.value = '';
            }}
          />
          <ForgeSpecularButton
            variant="primary"
            loading={pending}
            icon={<Paperclip size={14} />}
            onClick={() => (owner ? (desktop() ? void attach(null, true) : input.current?.click()) : onCreate())}
          >
            {pending ? 'Attaching…' : 'Attach file'}
          </ForgeSpecularButton>
        </div>
      </div>

      {error ? (
        <div className="notice error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="files-grid">
        <section className="panel file-list">
          <header>
            <h3>
              Attachments <span className="count-badge">{attachments.length}</span>
            </h3>
          </header>
          <div className="tree-filter">
            <Search size={14} />
            <input
              aria-label="Filter files"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter files…"
            />
          </div>
          {attachments
            .filter((r) => r.asset.name.toLowerCase().includes(filter.toLowerCase()))
            .map((row) => (
              <button
                type="button"
                className={`link-list-row${file?.asset.file === row.asset.file && file.owner === row.owner ? ' active' : ''}`}
                key={`${row.owner}:${row.asset.file}`}
                onClick={() => onSelect(row)}
              >
                <span className="list-glyph">
                  <AssetIcon asset={row.asset} size={16} />
                </span>
                <span>
                  {row.asset.name}
                  <small>
                    {ext(row.asset)} · {formatSize(row.asset.size)}
                  </small>
                </span>
              </button>
            ))}
          {!attachments.length ? <p className="small muted">Attach a local file to start.</p> : null}
        </section>

        <section
          className="panel file-preview"
          onDragOver={(e) => {
            if (owner) {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            void attach(e.dataTransfer.files.item(0));
          }}
        >
          {file ? (
            <>
              <header>
                <div>
                  <span className="eyebrow">LOCAL FILE</span>
                  <h2>{file.asset.name}</h2>
                  <button type="button" className="subtle-link" onClick={() => onJump(file.owner)}>
                    <FileText size={13} /> {artifacts.find((a) => a.id === file.owner)?.title || file.owner}{' '}
                    <ArrowUpRight size={12} />
                  </button>
                </div>
                <div className="row-actions">
                  <ForgeSpecularButton
                    variant="secondary"
                    size="sm"
                    icon={<Copy size={13} />}
                    title="Copy Markdown link"
                    onClick={() =>
                      copyText(`[${file.asset.name}](asset:${file.asset.id})`)
                        .then(() => onNotify('Markdown link copied'))
                        .catch((e) => onNotify(message(e)))
                    }
                  >
                    Copy link
                  </ForgeSpecularButton>
                  <a
                    className="forge-btn"
                    data-variant="secondary"
                    data-size="sm"
                    href={assetApi(project.id, file.asset, 'download')}
                    download={file.asset.name}
                  >
                    <span className="forge-btn-content">
                      <ArrowDownToLine size={13} /> Original
                    </span>
                  </a>
                </div>
              </header>

              {loading ? (
                <div className="blank">
                  <p>Indexing document locally…</p>
                </div>
              ) : preview ? (
                <>
                  <div className="file-details">
                    <span className="metric-chip mono">{ext(file.asset)}</span> <span>{preview.details}</span>
                    {preview.truncated ? <span className="metric-chip">Preview excerpt</span> : null}
                    {file.asset.type === 'application/pdf' ? (
                      <div style={{ marginLeft: 'auto' }}>
                        <ForgeRubberSegment<'text' | 'page'>
                          ariaLabel="PDF preview mode"
                          size="sm"
                          value={fileMode}
                          onChange={setFileMode}
                          options={[
                            { value: 'text', label: 'Text' },
                            { value: 'page', label: 'First page' },
                          ]}
                        />
                      </div>
                    ) : null}
                  </div>
                  {file.asset.type === 'application/pdf' && fileMode === 'page' ? (
                    renderError ? (
                      <div className="notice file-render-error">
                        The first page could not be rendered. Use Text or download the original PDF.
                      </div>
                    ) : (
                      <div className="asset-image pdf-page">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={assetApi(project.id, file.asset, 'render')}
                          alt="Raster preview of the first PDF page"
                          onError={() => setRenderError(true)}
                        />
                      </div>
                    )
                  ) : preview.mode === 'image' ? (
                    <div className="asset-image">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={assetApi(project.id, file.asset, 'inline')} alt={file.asset.name} />
                    </div>
                  ) : preview.mode === 'table' ? (
                    <div className="file-table">
                      <table>
                        <tbody>
                          {preview.rows?.map((row, i) => (
                            <tr key={i}>
                              {row.map((cell, j) => (i === 0 ? <th key={j}>{cell}</th> : <td key={j}>{cell}</td>))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <pre className="office-text">{preview.text || 'No extractable text in this file.'}</pre>
                  )}
                  {!file.asset.type.startsWith('image/') ? (
                    <p className="preview-note">
                      Read-only extracted preview. Download the original to preserve formatting, formulas, or slide layout.
                    </p>
                  ) : null}
                </>
              ) : null}
            </>
          ) : (
            <Blank
              title="No files to preview"
              description="Attach a visual, spreadsheet, slide deck, Word document, or PDF to an artifact."
              icon={<Paperclip size={22} />}
            />
          )}
        </section>
      </div>
    </div>
  );
}
