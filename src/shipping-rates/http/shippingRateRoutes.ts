import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import type { ShippingRateRepository } from '../application/ports/shippingRateRepository.js';
import { registerShippingRate } from '../application/commands/registerShippingRate.js';
import { retireShippingRate } from '../application/commands/retireShippingRate.js';
import { reviseShippingRate } from '../application/commands/reviseShippingRate.js';
import { searchShippingRates } from '../application/queries/searchShippingRates.js';
import { ShippingRateValidationError } from '../domain/shippingRate.js';
import { formatZodErrors, idSchema, parseShippingRatePayload, searchShippingRatesSchema } from './requestValidation.js';

export function createShippingRateRouter(repository: ShippingRateRepository) {
  const router = Router();
  const search = searchShippingRates(repository);
  const register = registerShippingRate(repository);
  const revise = reviseShippingRate(repository);
  const retire = retireShippingRate(repository);

  router.get('/', async (req, res, next) => {
    try {
      res.json(await search(searchShippingRatesSchema.parse(req.query)));
    } catch (error) {
      next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const rate = await register(parseShippingRatePayload(req.body));
      res.status(201).json(rate);
    } catch (error) {
      next(error);
    }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      const rate = await revise(idSchema.parse(req.params.id), parseShippingRatePayload(req.body));
      res.json(rate);
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      res.json(await retire(idSchema.parse(req.params.id)));
    } catch (error) {
      next(error);
    }
  });

  router.use(handleShippingRateValidationError);
  return router;
}

function handleShippingRateValidationError(error: unknown, _req: Request, res: Response, next: NextFunction) {
  if (error instanceof z.ZodError) {
    res.status(400).json({ message: 'Datos invalidos', errors: formatZodErrors(error) });
    return;
  }

  if (error instanceof ShippingRateValidationError) {
    res.status(400).json({ message: error.message, errors: error.errors });
    return;
  }

  next(error);
}
