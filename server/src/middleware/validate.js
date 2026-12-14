import { ZodError } from 'zod';
import { badRequest } from '../lib/errors.js';

/** validate({ body, query, params }) with zod schemas. Parsed values replace the originals. */
export function validate(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.body) req.body = schemas.body.parse(req.body ?? {});
      if (schemas.query) req.validatedQuery = schemas.query.parse(req.query ?? {});
      if (schemas.params) req.params = schemas.params.parse(req.params ?? {});
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
        return next(badRequest(details[0] ? `${details[0].path ? details[0].path + ': ' : ''}${details[0].message}` : 'Invalid input', details));
      }
      next(err);
    }
  };
}
