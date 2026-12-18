import { Router } from 'express';
import { SchedulesController } from './controllers/SchedulesController';
import { isAdmin } from '../../shared/infra/http/middlewares/isAdmin';

const schedulesRoutes = Router();
const schedulesController = new SchedulesController();

schedulesRoutes.post('/events', isAdmin, schedulesController.createEvent); // Criar culto/ensaio
schedulesRoutes.post('/', isAdmin, schedulesController.createSchedule);   // Escalar alguém

export { schedulesRoutes };