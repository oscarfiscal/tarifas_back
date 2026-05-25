import { Router } from 'express';
import multer from 'multer';
import type {
  ShippingRateRepository,
  ShippingRateSheetParser
} from '../application/ports/shippingRateRepository.js';
import { importShippingRates } from '../application/commands/importShippingRates.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024
  },
  fileFilter: (_req, file, callback) => {
    if (!file.originalname.toLowerCase().endsWith('.xlsx')) {
      callback(new Error('Solo se aceptan archivos .xlsx'));
      return;
    }
    callback(null, true);
  }
});

export function createImportShippingRatesRouter(parser: ShippingRateSheetParser, repository: ShippingRateRepository) {
  const router = Router();
  const importRates = importShippingRates(parser, repository);

  router.post('/', upload.single('file'), async (req, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ message: 'Debe enviar un archivo en el campo file' });
        return;
      }

      const summary = await importRates(req.file.buffer);
      res.status(summary.invalidRows.length > 0 ? 207 : 200).json(summary);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
