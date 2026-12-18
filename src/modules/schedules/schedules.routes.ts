import { Router } from 'express';
import { SchedulesController } from './controllers/SchedulesController';
import { isAdmin } from '../../shared/infra/http/middlewares/isAdmin';
import { isAuthenticated } from '../../shared/infra/http/middlewares/isAuthenticated';

const schedulesRoutes = Router();
const schedulesController = new SchedulesController();

schedulesRoutes.post('/events', isAdmin, schedulesController.createEvent); // Criar culto/ensaio
schedulesRoutes.post('/', isAdmin, schedulesController.createSchedule);   // Escalar alguém

// Bloqueio de datas / indisponibilidades (Blockout Dates)
schedulesRoutes.get('/blockouts', isAuthenticated, schedulesController.listBlockouts);
schedulesRoutes.post('/blockouts', isAuthenticated, schedulesController.createBlockout);
schedulesRoutes.delete('/blockouts/:id', isAuthenticated, schedulesController.deleteBlockout);

export { schedulesRoutes };