import { Router } from 'express';
import multer from 'multer';
import mongoose from 'mongoose';
import { Readable } from 'node:stream';
import { config } from '../config.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { badRequest, notFound, forbidden } from '../lib/errors.js';

export const filesRoutes = Router();
filesRoutes.use(requireAuth);

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'uploads' });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.maxUploadBytes, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) return cb(null, true);
    cb(badRequest('Only PDF files can be uploaded. Link to other material instead.'));
  },
});

filesRoutes.post('/', requireRole('teacher', 'admin'), upload.single('file'), async (req, res) => {
  if (!req.file) throw badRequest('Attach a PDF as the "file" field');
  const name = req.file.originalname.replace(/[^\w.\- ()]/g, '_').slice(0, 150) || 'document.pdf';
  const stream = bucket().openUploadStream(name, {
    contentType: 'application/pdf',
    metadata: { institutionId: req.institutionId, uploadedBy: req.user._id, size: req.file.size },
  });
  await new Promise((resolve, reject) => {
    Readable.from(req.file.buffer).pipe(stream).on('finish', resolve).on('error', reject);
  });
  res.status(201).json({ id: String(stream.id), name, size: req.file.size, url: `/api/files/${stream.id}` });
});

async function findFile(req) {
  let id;
  try {
    id = new mongoose.Types.ObjectId(req.params.id);
  } catch {
    throw notFound('File not found');
  }
  const [file] = await bucket().find({ _id: id }).toArray();
  if (!file || String(file.metadata?.institutionId) !== String(req.institutionId)) throw notFound('File not found');
  return file;
}

filesRoutes.get('/:id', async (req, res) => {
  const file = await findFile(req);
  res.setHeader('Content-Type', file.contentType || 'application/pdf');
  res.setHeader('Content-Length', file.length);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.filename)}"`);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  bucket().openDownloadStream(file._id).on('error', () => res.destroy()).pipe(res);
});

filesRoutes.delete('/:id', requireRole('teacher', 'admin'), async (req, res) => {
  const file = await findFile(req);
  if (req.user.role !== 'admin' && String(file.metadata?.uploadedBy) !== String(req.user._id)) throw forbidden('Only the uploader or an admin can delete this file');
  await bucket().delete(file._id);
  res.json({ ok: true });
});
