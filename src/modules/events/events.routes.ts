import { Router } from 'express';
import { EventsController } from './controllers/EventsController';
import { isAuthenticated } from '../../shared/infra/http/middlewares/isAuthenticated';
import { isAdmin } from '../../shared/infra/http/middlewares/isAdmin';
import multer from 'multer';
import { uploadConfig } from '../../config/upload';

const eventsRoutes = Router();
const eventsController = new EventsController();
const upload = multer(uploadConfig);

// Rotas (Autenticadas)
eventsRoutes.get('/', isAuthenticated, eventsController.list);
eventsRoutes.get('/:id', isAuthenticated, eventsController.show);
eventsRoutes.patch('/:id/team/status', isAuthenticated, eventsController.updateMyTeamStatus);

// Rotas protegidas (só administradores podem alterar)
eventsRoutes.post('/', isAdmin, eventsController.create);
eventsRoutes.put('/:id', isAdmin, eventsController.update);
eventsRoutes.delete('/:id', isAdmin, eventsController.delete);

// Rotas de repertório (músicas no evento)
eventsRoutes.put('/:id/songs/reorder', isAdmin, eventsController.reorderSongs);
eventsRoutes.post('/:id/songs', isAdmin, eventsController.addSong);
eventsRoutes.put('/:id/songs/:songId', isAdmin, eventsController.updateSong);
eventsRoutes.delete('/:id/songs/:songId', isAdmin, eventsController.removeSong);

// Rotas de equipe (usuários no evento)
eventsRoutes.post('/:id/team', isAdmin, eventsController.addTeamMember);
eventsRoutes.post('/:id/apply-team', isAdmin, eventsController.applyTeam);
eventsRoutes.delete('/:id/team/:userId', isAdmin, eventsController.removeTeamMember);

// Rotas de anexos (upload)
eventsRoutes.post('/:id/attachments', isAdmin, upload.single('file'), eventsController.uploadAttachment);
eventsRoutes.delete('/:id/attachments/:attachmentId', isAdmin, eventsController.removeAttachment);

// Ordem do culto (Service Flow)
eventsRoutes.get('/:id/flow', isAuthenticated, eventsController.listServiceFlow);
eventsRoutes.put('/:id/flow/reorder', isAdmin, eventsController.reorderServiceFlow);
eventsRoutes.post('/:id/flow/copy', isAdmin, eventsController.copyServiceFlow);
eventsRoutes.post('/:id/flow', isAdmin, eventsController.addServiceFlowItem);
eventsRoutes.put('/:id/flow/:itemId', isAdmin, eventsController.updateServiceFlowItem);
eventsRoutes.delete('/:id/flow/:itemId', isAdmin, eventsController.removeServiceFlowItem);

export { eventsRoutes };
