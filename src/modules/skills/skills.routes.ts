import { Router } from 'express';
import { SkillsController } from './controllers/SkillsController';
import { isAdmin } from '../../shared/infra/http/middlewares/isAdmin';

const skillsRoutes = Router();
const skillsController = new SkillsController();

// Leitura pública (para carregar opções em um select)
skillsRoutes.get('/', skillsController.list);
skillsRoutes.get('/:id', skillsController.show);

// Protegidas para administradores
skillsRoutes.post('/', isAdmin, skillsController.create);
skillsRoutes.put('/:id', isAdmin, skillsController.update);
skillsRoutes.delete('/:id', isAdmin, skillsController.delete);

export { skillsRoutes };
