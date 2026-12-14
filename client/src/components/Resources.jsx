import { useEffect, useState } from 'react';
import { ExternalLink, FileText, Youtube, Code2, BookOpen, Newspaper, Link as LinkIcon, Download } from 'lucide-react';
import { fetchBlob } from '../lib/api.js';
import { cn } from '../lib/utils.js';
import { Modal, Spinner, Button } from './ui.jsx';

export const RESOURCE_META = {
  link: { icon: LinkIcon, label: 'Link', tone: 'text-slate-600 bg-slate-50 ring-slate-200 hover:bg-slate-100' },
  video: { icon: Youtube, label: 'Video', tone: 'text-rose-700 bg-rose-50 ring-rose-200 hover:bg-rose-100' },
  article: { icon: Newspaper, label: 'Article', tone: 'text-sky-700 bg-sky-50 ring-sky-200 hover:bg-sky-100' },
  doc: { icon: BookOpen, label: 'Docs', tone: 'text-indigo-700 bg-indigo-50 ring-indigo-200 hover:bg-indigo-100' },
  pdf: { icon: FileText, label: 'PDF', tone: 'text-amber-800 bg-amber-50 ring-amber-200 hover:bg-amber-100' },
  leetcode: { icon: Code2, label: 'LeetCode', tone: 'text-orange-800 bg-orange-50 ring-orange-200 hover:bg-orange-100' },
};

export function youtubeId(url = '') {
  const m = url.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

const isInternalPdf = (r) => r.type === 'pdf' && r.url && r.url.startsWith('/api/files/');
const opensInline = (r) => isInternalPdf(r) || (r.type === 'video' && youtubeId(r.url));

export function ResourceChip({ resource, onOpen, size = 'sm' }) {
  const meta = RESOURCE_META[resource.type] || RESOURCE_META.link;
  const Icon = meta.icon;
  const classes = cn('inline-flex max-w-full items-center gap-1.5 rounded-md ring-1 ring-inset transition-colors', size === 'sm' ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-sm', meta.tone);
  if (opensInline(resource)) {
    return (
      <button type="button" onClick={() => onOpen(resource)} className={classes} title={resource.title}>
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">{resource.title}</span>
      </button>
    );
  }
  return (
    <a href={resource.url} target="_blank" rel="noopener noreferrer" className={classes} title={resource.title}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">{resource.title}</span>
      <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
    </a>
  );
}

export function ResourceViewer({ resource, onClose }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [error, setError] = useState('');
  const internal = resource && isInternalPdf(resource);

  useEffect(() => {
    if (!internal) return;
    let url;
    setBlobUrl(null);
    setError('');
    fetchBlob(resource.url)
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setBlobUrl(url);
      })
      .catch((e) => setError(e.message));
    return () => url && URL.revokeObjectURL(url);
  }, [resource, internal]);

  if (!resource) return null;
  const yt = resource.type === 'video' ? youtubeId(resource.url) : null;
  return (
    <Modal
      open
      onClose={onClose}
      title={resource.title}
      size="xl"
      footer={
        <>
          {internal && blobUrl && (
            <Button as="a" variant="secondary" size="sm" icon={Download} onClick={() => { const a = document.createElement('a'); a.href = blobUrl; a.download = resource.title.endsWith('.pdf') ? resource.title : `${resource.title}.pdf`; a.click(); }}>
              Download
            </Button>
          )}
          {yt && (
            <a href={resource.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100">
              Open on YouTube <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <Button size="sm" onClick={onClose}>Done</Button>
        </>
      }
    >
      {yt ? (
        <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
          <iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${yt}`} title={resource.title} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
        </div>
      ) : error ? (
        <p className="py-10 text-center text-sm text-rose-600">{error}</p>
      ) : !blobUrl ? (
        <div className="flex h-64 items-center justify-center"><Spinner /></div>
      ) : (
        <iframe src={blobUrl} title={resource.title} className="h-[70vh] w-full rounded-lg border border-slate-200" />
      )}
    </Modal>
  );
}

export function ResourceList({ resources = [], size = 'sm', className }) {
  const [open, setOpen] = useState(null);
  if (!resources.length) return null;
  return (
    <>
      <div className={cn('flex flex-wrap gap-1.5', className)}>
        {resources.map((r, i) => (
          <ResourceChip key={r._id || i} resource={r} onOpen={setOpen} size={size} />
        ))}
      </div>
      {open && <ResourceViewer resource={open} onClose={() => setOpen(null)} />}
    </>
  );
}
