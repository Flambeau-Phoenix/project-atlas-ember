'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Markdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowUpRight,
  BookOpen,
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Eye,
  FileText,
  FolderOpen,
  History,
  Link2,
  Network,
  PanelRightClose,
  Pencil,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import {
  artifactKinds,
  artifactStatuses,
  type Artifact,
  type Asset,
  type DocumentRecord,
  type Event,
  type Graph,
  type Kind,
  type Status,
} from '../../../packages/core-schema-and-agent-bridge/types';
import { GraphCanvas, type Selection } from './Architecture';
import { CanvasEditor } from './CanvasEditor';
import { FONT_FAMILIES, parseCanvasDocument, serializeCanvasDocument } from './canvasCodec';
import { applyFormatToTextarea, EditorToolbar, type FormatCommand } from './EditorToolbar';
import { LiveMarkdownEditor, type LiveEditorHandle } from './LiveMarkdownEditor';
import { getSuggestedDocs, type SuggestedDocPreset } from './SuggestedDocs';
import {
  ForgeAnimatedList,
  ForgeChipInput,
  ForgeCombobox,
  ForgeGlideSelect,
  ForgeRubberSegment,
  ForgeScrubField,
  ForgeSpecularButton,
  ForgeTreeSelect,
} from './forge';
import {
  api,
  assetApi,
  Blank,
  copyText,
  formatDate,
  IconButton,
  kindDescriptions,
  kindIcons,
  kindLabels,
  LabelTag,
  message,
  Modal,
  Pill,
  request,
  statusLabels,
} from './kit';

type TreeNode = { type: string; value?: string; children?: TreeNode[]; url?: string };

const wiki = () => (tree: TreeNode) => {
  const walk = (node: TreeNode) => {
    if (node.type === 'link' || !node.children) return;
    node.children = node.children.flatMap((child) => {
      if (child.type !== 'text' || !child.value) {
        walk(child);
        return [child];
      }
      const value = child.value;
      const parts: TreeNode[] = [];
      let start = 0;
      for (const match of value.matchAll(/\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g)) {
        const at = match.index || 0;
        if (at > start) parts.push({ type: 'text', value: value.slice(start, at) });
        parts.push({
          type: 'link',
          url: `ember-ref:${encodeURIComponent(match[1].trim())}`,
          children: [{ type: 'text', value: match[2]?.trim() || match[1].trim() }],
        });
        start = at + match[0].length;
      }
      if (!start) return [child];
      if (start < value.length) parts.push({ type: 'text', value: value.slice(start) });
      return parts;
    });
  };
  walk(tree);
};

const headingText = (children: ReactNode): string =>
  Array.isArray(children)
    ? children.map(headingText).join('')
    : typeof children === 'string' || typeof children === 'number'
      ? String(children)
      : children && typeof children === 'object' && 'props' in children
        ? headingText((children.props as { children?: ReactNode }).children)
        : '';

const headingSlug = (title: string) =>
  title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-');

export type ViewMode = 'canvas' | 'source' | 'split' | 'preview';

function CodeBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const text = headingText(children);
  return (
    <div className="doc-code-wrap">
      <div className="doc-code-copy">
        <ForgeSpecularButton
          variant="ghost"
          size="sm"
          success={copied}
          icon={copied ? <Check size={12} /> : <Copy size={12} />}
          onClick={() => {
            void copyText(text).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            });
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </ForgeSpecularButton>
      </div>
      <pre>{children}</pre>
    </div>
  );
}

export function DocumentView({
  doc,
  body,
  artifacts,
  graph,
  selection,
  mode,
  onEdit,
  onJump,
  onOpenCanvas,
  onSelectCanvas,
  onFile,
  onCreateChild,
  onChangeMode,
  seek,
  widgetVersion = 0,
}: {
  doc: DocumentRecord;
  body: string;
  artifacts: Artifact[];
  graph: Graph | null;
  selection: Selection | null;
  mode: ViewMode;
  onEdit: (text: string) => void;
  onJump: (target: string) => void;
  onOpenCanvas: () => void;
  onSelectCanvas: (s: Selection) => void;
  onFile: (asset: Asset, owner?: string) => void;
  onCreateChild?: (parentId: string) => void;
  onChangeMode?: (mode: ViewMode) => void;
  seek: { anchor: string; tick: number } | null;
  widgetVersion?: number;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const article = useRef<HTMLElement>(null);
  const previewLiveRef = useRef<LiveEditorHandle>(null);
  const [cursor, setCursor] = useState(-1);
  const [linkIndex, setLinkIndex] = useState(0);
  const [readingWidth, setReadingWidth] = useState(820);
  const [staticPreview, setStaticPreview] = useState(false);
  const parsedDoc = useMemo(() => parseCanvasDocument(body), [body]);
  const docTypographyStyle = useMemo(
    () => ({
      fontFamily: FONT_FAMILIES[parsedDoc.style.font].css,
      fontSize: `${parsedDoc.style.size}px`,
    }),
    [parsedDoc.style.font, parsedDoc.style.size],
  );

  const at = cursor < 0 ? null : body.slice(0, cursor).match(/\[\[([^\]\n|]{0,80})$/);
  const references = useMemo(
    () => [
      ...artifacts.filter((a) => a.id !== doc.meta.id).map((a) => ({ id: a.id, title: a.title, type: kindLabels[a.kind] })),
      ...(graph?.nodes || []).map((n) => ({ id: `node:${n.id}`, title: n.title, type: 'Node' })),
      ...(graph?.edges || []).map((e) => ({ id: `edge:${e.id}`, title: e.label || e.id, type: 'Edge' })),
    ],
    [artifacts, doc.meta.id, graph],
  );

  const suggestions = at
    ? references.filter((r) => `${r.id} ${r.title}`.toLowerCase().includes(at[1].toLowerCase())).slice(0, 7)
    : [];

  function insert(id: string) {
    if (!at || !input.current) return;
    const text = `[[${id}]]`;
    const start = cursor - at[0].length;
    onEdit(body.slice(0, start) + text + body.slice(cursor).replace(/^\]\]/, ''));
    setCursor(-1);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(start + text.length, start + text.length);
    });
  }

  function handleFormat(cmd: FormatCommand) {
    applyFormatToTextarea(input.current, body, cmd, onEdit);
  }

  function handleStyleChange(nextStyle: typeof parsedDoc.style) {
    onEdit(
      serializeCanvasDocument({
        style: nextStyle,
        narrative: parsedDoc.narrative,
        widgets: parsedDoc.widgets,
      }),
    );
  }

  useEffect(() => {
    if (!seek) return;
    requestAnimationFrame(() => {
      const line = seek.anchor.match(/^L(\d+)$/i);
      if (line && input.current) {
        const n = Number(line[1]);
        const lines = input.current.value.split('\n');
        const offset = lines.slice(0, Math.max(0, n - 1)).join('\n').length + (n > 1 ? 1 : 0);
        input.current.focus();
        input.current.setSelectionRange(offset, offset + (lines[n - 1]?.length || 0));
        input.current.scrollTop = Math.max(0, n - 4) * 23;
      } else if (article.current) {
        const found = [...article.current.querySelectorAll<HTMLElement>('[id]')].find((el) => el.id === seek.anchor);
        if (found) {
          found.scrollIntoView({ block: 'start', behavior: 'smooth' });
          found.tabIndex = -1;
          found.focus({ preventScroll: true });
        }
      }
    });
  }, [seek, mode, doc.meta.id]);

  const raw = body.replace(/^\s*#\s+[^\n]+\n+[ \t]*/, (line) => (line.trim().slice(2) === doc.meta.title ? '' : line));
  const chunks = raw.split(/^\s*<!--\s*ember:architecture\s*-->\s*$/m);
  const headingCounts = new Map<string, number>();
  const headingId = (c: ReactNode) => {
    const slug = headingSlug(headingText(c));
    const n = headingCounts.get(slug) || 0;
    headingCounts.set(slug, n + 1);
    return n ? `${slug}-${n}` : slug;
  };

  function safeLink(href: string, children: ReactNode) {
    if (href.startsWith('ember-ref:')) {
      const dest = decodeURIComponent(href.slice(10));
      const text = headingText(children);
      if (/^https?:\/\//i.test(dest)) {
        return (
          <a href={defaultUrlTransform(dest)} target="_blank" rel="noreferrer">
            {children}
            <ArrowUpRight size={12} />
          </a>
        );
      }
      const named = references.find((r) => r.id === dest.split('#')[0])?.title;
      return (
        <a
          href={`#${encodeURIComponent(dest)}`}
          className="cross-link"
          onClick={(e) => {
            e.preventDefault();
            onJump(dest);
          }}
        >
          {text === dest && named ? named : children}
        </a>
      );
    }
    if (href.startsWith('#') || /\.mdx?(?:#|$)/i.test(href) || references.some((r) => r.id === href.split('#')[0])) {
      return (
        <a
          href={href}
          onClick={(e) => {
            e.preventDefault();
            onJump(href);
          }}
        >
          {children}
        </a>
      );
    }
    if (/^https?:\/\//i.test(href)) {
      return (
        <a href={href} target="_blank" rel="noreferrer">
          {children}
          <ArrowUpRight size={11} />
        </a>
      );
    }
    const asset = doc.meta.assets?.find((a) => [a.name, a.file, `asset:${a.id}`].includes(href));
    return asset ? (
      <a
        href={assetApi(doc.meta.projectId, asset, 'download')}
        onClick={(e) => {
          e.preventDefault();
          onFile(asset, doc.meta.id);
        }}
      >
        {children}
      </a>
    ) : (
      <span title={href}>{children}</span>
    );
  }

  if (doc.meta.kind === 'folder' && mode === 'canvas') {
    const children = artifacts.filter((a) => a.parentId === doc.meta.id);
    return (
      <div className="preview-scroll">
        <div className="forge-folder-stage">
          <header className="doc-hero">
            <div className="forge-row-between">
              <div className="doc-kicker">
                <span className="eyebrow">
                  <FolderOpen size={15} /> FOLDER
                </span>
                <span className="revision mono">{children.length} ITEMS</span>
              </div>
              <div className="forge-row" style={{ gap: 8 }}>
                {onChangeMode ? (
                  <ForgeSpecularButton variant="ghost" size="sm" icon={<Code2 size={13} />} onClick={() => onChangeMode('source')}>
                    Edit folder notes
                  </ForgeSpecularButton>
                ) : null}
                {onCreateChild ? (
                  <ForgeSpecularButton variant="primary" size="sm" icon={<Plus size={13} />} onClick={() => onCreateChild(doc.meta.id)}>
                    New artifact here
                  </ForgeSpecularButton>
                ) : null}
              </div>
            </div>
            <h1>{doc.meta.title}</h1>
            {doc.meta.summary ? <p>{doc.meta.summary}</p> : null}
          </header>

          {children.length ? (
            <div className="forge-folder-grid">
              {children.map((child) => {
                const Icon = kindIcons[child.kind];
                return (
                  <button key={child.id} type="button" className="forge-folder-card" onClick={() => onJump(child.id)}>
                    <div className="forge-row-between">
                      <span className="forge-kicker">
                        <Icon size={12} /> {kindLabels[child.kind].toUpperCase()}
                      </span>
                      <Pill status={child.status} />
                    </div>
                    <strong>{child.title}</strong>
                    <small>{child.summary || child.id}</small>
                  </button>
                );
              })}
            </div>
          ) : (
            <Blank
              title="This folder is empty"
              description="Add a note, design doc, spec, or blank canvas inside this folder."
              icon={<FolderOpen size={22} />}
            >
              {onCreateChild ? (
                <ForgeSpecularButton variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => onCreateChild(doc.meta.id)}>
                  New artifact in {doc.meta.title}
                </ForgeSpecularButton>
              ) : null}
            </Blank>
          )}
        </div>
      </div>
    );
  }

  if (mode === 'canvas') {
    return (
      <CanvasEditor
        doc={doc}
        body={body}
        references={references}
        graph={graph}
        selection={selection}
        onEdit={onEdit}
        onJump={onJump}
        onOpenCanvas={onOpenCanvas}
        onSelectCanvas={onSelectCanvas}
        widgetVersion={widgetVersion}
      />
    );
  }

  return (
    <div className={`document-content mode-${mode}`}>
      {mode === 'source' || mode === 'split' ? (
        <section className="editor-pane">
          <header>
            <span>
              <Code2 size={15} /> MARKDOWN SOURCE
            </span>
            <span className="mono muted">{doc.meta.file}</span>
          </header>

          <EditorToolbar
            style={parsedDoc.style}
            onStyleChange={handleStyleChange}
            onFormat={handleFormat}
            references={references}
          />

          <div className="editor-area">
            <textarea
              ref={input}
              value={body}
              style={parsedDoc.style.font !== 'sans' || parsedDoc.style.size !== 14 ? docTypographyStyle : undefined}
              aria-label="Markdown source"
              spellCheck={false}
              onBlur={() => setTimeout(() => setCursor(-1), 160)}
              onChange={(e) => {
                onEdit(e.target.value);
                setCursor(e.target.selectionStart);
                setLinkIndex(0);
              }}
              onClick={(e) => setCursor(e.currentTarget.selectionStart)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
                  e.preventDefault();
                  handleFormat({ kind: 'wrap', before: '**', after: '**', placeholder: 'bold text' });
                  return;
                }
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'i') {
                  e.preventDefault();
                  handleFormat({ kind: 'wrap', before: '*', after: '*', placeholder: 'italic text' });
                  return;
                }
                if (!suggestions.length) return;
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  setLinkIndex((i) => (i + suggestions.length + (e.key === 'ArrowDown' ? 1 : -1)) % suggestions.length);
                } else if (e.key === 'Tab' || e.key === 'Enter') {
                  e.preventDefault();
                  insert(suggestions[linkIndex % suggestions.length].id);
                } else if (e.key === 'Escape') {
                  setCursor(-1);
                  e.stopPropagation();
                }
              }}
            />
          </div>

          {suggestions.length > 0 ? (
            <div className="wiki-suggestions popover">
              <div className="eyebrow">LINK TO ARTIFACT OR NODE</div>
              {suggestions.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => insert(s.id)}
                  className={`menu-row${i === linkIndex ? ' active' : ''}`}
                >
                  <Link2 size={13} />
                  <span>
                    {s.title}
                    <small className="mono">{s.id}</small>
                  </span>
                  <small>{s.type}</small>
                </button>
              ))}
            </div>
          ) : null}

          <footer>
            <span>
              {body.split('\n').length} lines · {body.length.toLocaleString('en-US')} characters
            </span>
            <span>
              Type <kbd>[[</kbd> to link · <kbd>Ctrl B</kbd> bold · <kbd>Ctrl I</kbd> italic
            </span>
          </footer>
        </section>
      ) : null}

      {mode === 'split' || mode === 'preview' ? (
        <div className="forge-preview-live-shell">
          {mode === 'preview' ? (
            <EditorToolbar
              style={parsedDoc.style}
              onStyleChange={handleStyleChange}
              onFormat={(cmd) => {
                setStaticPreview(false);
                previewLiveRef.current?.applyFormat(cmd);
              }}
              references={references}
            />
          ) : null}
          <div className="preview-scroll">
            <article className="document-article" ref={article} style={{ maxWidth: readingWidth }}>
              <header className="doc-hero">
                <div className="forge-row-between">
                  <div className="doc-kicker">
                    <span className="eyebrow">
                      <FileText size={15} />
                      {kindLabels[doc.meta.kind].toUpperCase()}
                    </span>
                    <span className="revision mono">REV {String(doc.meta.revision).padStart(2, '0')}</span>
                  </div>
                  <div className="forge-row" style={{ gap: 8, alignItems: 'center' }}>
                    <button
                      type="button"
                      className={`forge-ed-pill${!staticPreview ? ' is-active' : ''}`}
                      onClick={() => setStaticPreview((v) => !v)}
                      title={staticPreview ? 'Switch to live direct preview editing' : 'Switch to static read-only preview'}
                    >
                      {staticPreview ? <Pencil size={12} /> : <Eye size={12} />}
                      <span>{staticPreview ? 'Live Edit' : 'Read Only'}</span>
                    </button>
                    <ForgeScrubField
                      label="Width"
                      value={readingWidth}
                      onChange={setReadingWidth}
                      min={620}
                      max={1080}
                      step={20}
                      unit="px"
                    />
                  </div>
                </div>
                <h1 id={headingSlug(doc.meta.title)}>{doc.meta.title}</h1>
                {doc.meta.summary ? <p>{doc.meta.summary}</p> : null}
                <div className="doc-tags">
                  <Pill status={doc.meta.status} />
                  {doc.meta.labels.map((label) => (
                    <LabelTag key={label} label={label} />
                  ))}
                </div>
              </header>

              {!staticPreview ? (
                <LiveMarkdownEditor
                  ref={previewLiveRef}
                  value={parsedDoc.narrative}
                  style={docTypographyStyle}
                  references={references}
                  graph={graph}
                  selection={selection}
                  onChange={(nextNarrative) =>
                    onEdit(
                      serializeCanvasDocument({
                        style: parsedDoc.style,
                        narrative: nextNarrative,
                        widgets: parsedDoc.widgets,
                      }),
                    )
                  }
                  onJump={onJump}
                  onOpenCanvas={onOpenCanvas}
                  onSelectCanvas={onSelectCanvas}
                />
              ) : (
                chunks.map((text, i) => (
                  <div key={i} className="document-chunk">
                    {i > 0 && graph ? (
                      <GraphCanvas graph={graph} selection={selection} onSelect={onSelectCanvas} onOpen={onOpenCanvas} />
                    ) : null}
                    <div className="markdown-body" style={docTypographyStyle}>
                      <Markdown
                        remarkPlugins={[remarkGfm, wiki]}
                        skipHtml
                        urlTransform={(url) =>
                          url.startsWith('ember-ref:') || url.startsWith('asset:') ? url : defaultUrlTransform(url)
                        }
                        components={{
                          h1: ({ children }) => <h1 id={headingId(children)}>{children}</h1>,
                          h2: ({ children }) => <h2 id={headingId(children)}>{children}</h2>,
                          h3: ({ children }) => <h3 id={headingId(children)}>{children}</h3>,
                          h4: ({ children }) => <h4 id={headingId(children)}>{children}</h4>,
                          h5: ({ children }) => <h5 id={headingId(children)}>{children}</h5>,
                          h6: ({ children }) => <h6 id={headingId(children)}>{children}</h6>,
                          a: ({ href = '', children }) => safeLink(href, children),
                          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
                          img: ({ src, alt }) => {
                            const a = doc.meta.assets?.find((f) =>
                              [f.file, f.name, `asset:${f.id}`].includes(typeof src === 'string' ? src : ''),
                            );
                            return a?.type.startsWith('image/') ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={assetApi(doc.meta.projectId, a, 'inline')} alt={alt || a.name} loading="lazy" />
                            ) : (
                              <span className="muted">{alt || 'Image'} (attach the file to show a local preview)</span>
                            );
                          },
                          table: ({ children }) => (
                            <div className="markdown-table">
                              <table>{children}</table>
                            </div>
                          ),
                        }}
                      >
                        {text}
                      </Markdown>
                    </div>
                  </div>
                ))
              )}

            {Boolean(doc.meta.assets?.length) ? (
              <section className="doc-attachments">
                <h2>Attachments</h2>
                {doc.meta.assets?.map((asset) => (
                  <button
                    type="button"
                    className="link-list-row"
                    key={asset.file}
                    onClick={() => onFile(asset, doc.meta.id)}
                  >
                    <FileText size={15} />
                    <span>{asset.name}</span>
                    <ArrowUpRight size={14} />
                  </button>
                ))}
              </section>
            ) : null}

            {staticPreview && !raw.trim() ? <p className="muted">This artifact has no Markdown body yet.</p> : null}
          </article>
        </div>
        </div>
      ) : null}
    </div>
  );
}

type InspectorProps = {
  doc: DocumentRecord;
  tab: 'inspector' | 'activity';
  onTab: (tab: 'inspector' | 'activity') => void;
  onHide: () => void;
  onMetadata: (raw?: boolean) => void;
  onJump: (target: string) => void;
  onNotify: (text: string) => void;
  events: Event[];
  onEvent: (event: Event) => void;
  onFiles: () => void;
};

export function Inspector({
  doc,
  tab,
  onTab,
  onHide,
  onMetadata,
  onJump,
  onNotify,
  events,
  onEvent,
  onFiles,
}: InspectorProps) {
  const [all, setAll] = useState(false);
  const [raw, setRaw] = useState(false);
  const from = [...doc.incoming].sort((a, b) => Number(b.source === 'Frontmatter') - Number(a.source === 'Frontmatter'));

  return (
    <>
      <div className="dock-tabs" style={{ alignItems: 'center', padding: '0 8px' }}>
        <ForgeRubberSegment<'inspector' | 'activity'>
          ariaLabel="Inspector view"
          size="sm"
          value={tab}
          onChange={onTab}
          options={[
            { value: 'inspector', label: 'Inspector', icon: <SlidersHorizontal size={12} /> },
            { value: 'activity', label: 'Activity', icon: <History size={12} /> },
          ]}
        />
        <IconButton title="Hide inspector" onClick={onHide}>
          <PanelRightClose size={16} />
        </IconButton>
      </div>

      <div className="inspector-scroll">
        {tab === 'inspector' ? (
          <>
            <section className="inspect-section properties">
              <header>
                <h2>Properties</h2>
                <IconButton title="Edit artifact properties" onClick={() => onMetadata()}>
                  <SlidersHorizontal size={14} />
                </IconButton>
              </header>
              <dl>
                <div>
                  <dt>Artifact ID</dt>
                  <dd className="id-value">
                    <code title={doc.meta.id}>{doc.meta.id}</code>
                    <IconButton
                      title="Copy artifact ID"
                      onClick={() =>
                        copyText(doc.meta.id)
                          .then(() => onNotify('Artifact ID copied'))
                          .catch((e) => onNotify(message(e)))
                      }
                    >
                      <Copy size={12} />
                    </IconButton>
                  </dd>
                </div>
                <div>
                  <dt>Type</dt>
                  <dd>{kindLabels[doc.meta.kind]}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>
                    <Pill status={doc.meta.status} />
                  </dd>
                </div>
                <div>
                  <dt>Revision</dt>
                  <dd className="mono">r{doc.meta.revision}</dd>
                </div>
                <div>
                  <dt>Updated</dt>
                  <dd>{formatDate(doc.meta.updatedAt)}</dd>
                </div>
              </dl>
            </section>

            <section className="inspect-section">
              <header>
                <h2>
                  Labels <span className="count-badge">{doc.meta.labels.length}</span>
                </h2>
                <IconButton title="Edit labels" onClick={() => onMetadata()}>
                  <Plus size={15} />
                </IconButton>
              </header>
              <div className="label-row">
                {doc.meta.labels.map((l) => (
                  <LabelTag key={l} label={l} />
                ))}
                {!doc.meta.labels.length ? <span className="muted small">No labels yet</span> : null}
              </div>
            </section>

            <section className="inspect-section">
              <header>
                <h2>
                  <Link2 size={14} /> Backlinks <span className="count-badge">{from.length}</span>
                </h2>
              </header>
              <div className="link-column">
                {(all ? from : from.slice(0, 3)).map((link) => {
                  const Icon = kindIcons[link.kind];
                  return (
                    <button type="button" className="link-list-row" key={link.id} onClick={() => onJump(link.id)}>
                      <span className="list-glyph">
                        <Icon size={14} />
                      </span>
                      <span>
                        {link.title}
                        <small>{link.source === 'Frontmatter' ? 'Artifact reference' : 'Markdown link'}</small>
                      </span>
                      <ArrowUpRight size={13} className="row-arrow" />
                    </button>
                  );
                })}
                {!from.length ? <p className="muted small">No other artifacts link here yet.</p> : null}
              </div>
              {from.length > 3 ? (
                <button className="subtle-link" type="button" onClick={() => setAll(!all)}>
                  {all ? 'Show fewer' : `View all ${from.length} backlinks`} <ChevronRight size={12} />
                </button>
              ) : null}
            </section>

            <section className="inspect-section">
              <header>
                <h2>
                  <Network size={14} /> Architecture links <span className="count-badge">{doc.graphRefs.length}</span>
                </h2>
              </header>
              <div className="link-column">
                {doc.graphRefs.map((link) => (
                  <button
                    type="button"
                    className="link-list-row architecture-link"
                    key={link.kind + link.id}
                    onClick={() => onJump(`${link.kind}:${link.id}`)}
                  >
                    <span className="list-glyph">
                      <Network size={14} />
                    </span>
                    <span>
                      {link.title}
                      <small>
                        {link.kind === 'node' ? 'Architecture node' : 'Architecture edge'}
                        {link.anchor ? ` · #${link.anchor}` : ''}
                      </small>
                    </span>
                    <ArrowUpRight size={13} className="row-arrow" />
                  </button>
                ))}
                {!doc.graphRefs.length ? <p className="muted small">No graph connections yet.</p> : null}
              </div>
            </section>

            <section className="inspect-section frontmatter">
              <header>
                <button className="quiet-button fm-toggle" type="button" onClick={() => setRaw((v) => !v)} aria-expanded={raw}>
                  <Braces size={15} /> <strong>Frontmatter</strong> {raw ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </button>
                <button className="text-button" type="button" onClick={() => onMetadata(true)}>
                  Edit YAML
                </button>
              </header>
              {raw ? <pre>{doc.frontmatter}</pre> : null}
            </section>

            {Boolean(doc.meta.assets?.length) ? (
              <section className="inspect-section">
                <header>
                  <h2>
                    Attachments <span className="count-badge">{doc.meta.assets?.length}</span>
                  </h2>
                  <button type="button" className="text-button" onClick={onFiles}>
                    View
                  </button>
                </header>
              </section>
            ) : null}
          </>
        ) : (
          <section className="inspect-section">
            <header>
              <h2>Revision activity</h2>
            </header>
            {events.length ? (
              <ForgeAnimatedList
                items={events.map((event) => ({
                  id: event.id,
                  content: (
                    <button className="link-list-row" type="button" onClick={() => onEvent(event)}>
                      <span className="list-glyph">
                        <History size={14} />
                      </span>
                      <span>
                        {event.actor} · {event.action}
                        <small>
                          {formatDate(event.at)} · r{event.revision}
                        </small>
                      </span>
                      <ChevronRight size={14} className="row-arrow" />
                    </button>
                  ),
                }))}
              />
            ) : (
              <Blank
                title="No recorded changes"
                description="Saved edits and agent writes will appear here with their diffs."
                icon={<History size={20} />}
              />
            )}
          </section>
        )}
      </div>
    </>
  );
}

export function MetadataDialog({
  doc,
  artifacts,
  rawInitially,
  onClose,
  onApply,
}: {
  doc: DocumentRecord;
  artifacts: Artifact[];
  rawInitially: boolean;
  onClose: () => void;
  onApply: (value: { frontmatter?: string; meta?: Partial<Artifact> }) => Promise<void>;
}) {
  const [raw, setRaw] = useState(rawInitially);
  const [text, setText] = useState(doc.frontmatter);
  const [title, setTitle] = useState(doc.meta.title);
  const [summary, setSummary] = useState(doc.meta.summary || '');
  const [kind, setKind] = useState<Kind>(doc.meta.kind);
  const [status, setStatus] = useState<Status>(doc.meta.status);
  const [parentId, setParentId] = useState(doc.meta.parentId || '');
  const [labels, setLabels] = useState<string[]>(doc.meta.labels);
  const [linksText, setLinksText] = useState(doc.meta.links.join('\n'));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [err, setErr] = useState('');

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setErr('');
    setNotice('');
    try {
      if (raw) {
        await onApply({ frontmatter: text });
      } else {
        await onApply({
          meta: {
            title,
            kind,
            status,
            summary,
            parentId: parentId || null,
            labels,
            links: linksText
              .split('\n')
              .map((x) => x.trim())
              .filter(Boolean),
          },
        });
      }
      onClose();
    } catch (error) {
      setErr(message(error));
    } finally {
      setSaving(false);
    }
  }

  async function validate() {
    setErr('');
    setNotice('');
    try {
      await request(`${api}/validate`, { method: 'POST', data: { frontmatter: text } });
      setNotice('Frontmatter matches the artifact schema. References are checked when saving.');
    } catch (e) {
      setErr(message(e));
    }
  }

  return (
    <Modal title="Artifact properties" kicker={doc.meta.id} wide onClose={onClose}>
      <form onSubmit={save} className="forge-stack">
        <ForgeRubberSegment<'fields' | 'raw'>
          ariaLabel="Metadata editor mode"
          size="sm"
          value={raw ? 'raw' : 'fields'}
          onChange={(v) => {
            setRaw(v === 'raw');
            setErr('');
            setNotice('');
          }}
          options={[
            { value: 'fields', label: 'Fields', icon: <SlidersHorizontal size={12} /> },
            { value: 'raw', label: 'YAML / JSON', icon: <Braces size={12} /> },
          ]}
        />

        {err ? (
          <div className="notice error" role="alert">
            {err}
          </div>
        ) : null}
        {notice ? <div className="notice">{notice}</div> : null}

        {raw ? (
          <>
            <div className="forge-field">
              <span className="forge-field-label">Frontmatter</span>
              <textarea
                className="forge-textarea forge-mono"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={14}
                spellCheck={false}
              />
            </div>
            <p className="muted small">
              Edit the fields without the enclosing --- lines. IDs, revision, timestamp, and attachments are managed by the workspace.
            </p>
          </>
        ) : (
          <>
            <div className="forge-form-grid-2">
              <div className="forge-field">
                <span className="forge-field-label">Title</span>
                <input className="forge-input" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={130} />
              </div>
              <div className="forge-field">
                <span className="forge-field-label">Summary</span>
                <input className="forge-input" value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={500} />
              </div>
            </div>

            <div className="forge-form-grid-2">
              <div className="forge-field">
                <span className="forge-field-label">Type</span>
                <ForgeCombobox
                  ariaLabel="Artifact type"
                  value={kind}
                  onChange={(v) => setKind(v as Kind)}
                  options={artifactKinds.map((k) => {
                    const Icon = kindIcons[k];
                    return {
                      value: k,
                      label: kindLabels[k],
                      description: kindDescriptions[k],
                      tag: k,
                      icon: <Icon size={14} />,
                    };
                  })}
                />
              </div>
              <div className="forge-field">
                <span className="forge-field-label">Status</span>
                <ForgeGlideSelect
                  ariaLabel="Artifact status"
                  value={status}
                  onChange={(v) => setStatus(v as Status)}
                  options={artifactStatuses.map((s) => ({ value: s, label: statusLabels[s] }))}
                />
              </div>
            </div>

            <div className="forge-field">
              <span className="forge-field-label">Parent</span>
              <ForgeTreeSelect
                ariaLabel="Parent artifact"
                value={parentId}
                onChange={setParentId}
                nodes={artifacts
                  .filter((a) => a.id !== doc.meta.id)
                  .map((a) => {
                    const Icon = kindIcons[a.kind];
                    return {
                      id: a.id,
                      title: a.title,
                      parentId: a.parentId,
                      kindLabel: kindLabels[a.kind],
                      icon: <Icon size={14} />,
                    };
                  })}
              />
            </div>

            <div className="forge-field">
              <span className="forge-field-label">Labels</span>
              <ForgeChipInput values={labels} onChange={setLabels} suggestions={['architecture', 'backend', 'api', 'planning']} />
            </div>

            <div className="forge-field">
              <span className="forge-field-label">
                Artifact links <small>one per line</small>
              </span>
              <textarea
                className="forge-textarea forge-mono"
                rows={3}
                value={linksText}
                onChange={(e) => setLinksText(e.target.value)}
                placeholder="artifact-id#section or node:node-id"
              />
            </div>
          </>
        )}

        <div className="modal-actions">
          <ForgeSpecularButton variant="secondary" onClick={onClose}>
            Cancel
          </ForgeSpecularButton>
          {raw ? (
            <ForgeSpecularButton variant="secondary" onClick={() => void validate()}>
              Validate
            </ForgeSpecularButton>
          ) : null}
          <ForgeSpecularButton type="submit" variant="primary" loading={saving}>
            {saving ? 'Saving…' : 'Save properties'}
          </ForgeSpecularButton>
        </div>
      </form>
    </Modal>
  );
}

export function NoDocument({
  onNew,
  hasProject,
  artifacts = [],
  onCreatePreset,
}: {
  onNew: () => void;
  hasProject: boolean;
  artifacts?: Artifact[];
  onCreatePreset?: (preset: SuggestedDocPreset) => void;
}) {
  if (!hasProject) {
    return (
      <Blank
        title="Create or open a project"
        description="Projects and artifacts are stored as ordinary files in your local workspace."
        icon={<BookOpen size={23} />}
      >
        <ForgeSpecularButton variant="primary" icon={<Plus size={15} />} onClick={onNew}>
          New project
        </ForgeSpecularButton>
      </Blank>
    );
  }

  const { primary, all } = getSuggestedDocs(artifacts);
  const PrimaryIcon = primary.icon;

  return (
    <div className="forge-empty-workspace">
      <div className="forge-empty-hero">
        <span className="forge-kicker">SUGGESTED NEXT ARTIFACT</span>
        <h2>{primary.title}</h2>
        <p>{primary.reason}</p>
        <div className="forge-row" style={{ gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          {onCreatePreset ? (
            <ForgeSpecularButton variant="primary" icon={<PrimaryIcon size={15} />} onClick={() => onCreatePreset(primary)}>
              Create {primary.title}
            </ForgeSpecularButton>
          ) : null}
          <ForgeSpecularButton variant="secondary" icon={<Plus size={15} />} onClick={onNew}>
            Custom artifact
          </ForgeSpecularButton>
        </div>
      </div>

      {onCreatePreset && all.length > 1 ? (
        <div className="forge-suggest-grid">
          {all.map((preset) => {
            const Icon = preset.icon;
            return (
              <button key={preset.id} type="button" className="forge-folder-card" onClick={() => onCreatePreset(preset)}>
                <span className="forge-kicker">
                  <Icon size={12} /> {preset.isBlankCanvas ? 'WHITEBOARD' : kindLabels[preset.kind].toUpperCase()}
                </span>
                <strong>{preset.title}</strong>
                <small>{preset.summary}</small>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
