import { Request, Response, NextFunction } from 'express';
import { verify } from 'jsonwebtoken';
import { getUserTokenVersion } from '../../../utils/tokenVersion';

// Formato que esperamos de dentro do Token
interface TokenPayload {
  iat: number;
  exp: number;
  sub: string;
  role?: string;
  organization_id?: string;
  is_super_admin?: boolean;
  token_version?: number;
}

export async function isAuthenticated(
  request: Request,
  response: Response,
  next: NextFunction
) {
  const authHeader = request.headers.authorization;

  if (!authHeader) {
    return response.status(401).json({ error: 'Token não enviado (JWT Token is missing).' });
  }

  const [, token] = authHeader.split(' ');

  try {
    const decoded = verify(token, process.env.JWT_SECRET as string);
    const { sub, organization_id, role, is_super_admin, token_version } = decoded as TokenPayload;

    const currentVersion = await getUserTokenVersion(sub);
    if (currentVersion === null) {
      return response.status(401).json({ error: 'Usuário não encontrado ou sessão encerrada.' });
    }
    if (token_version !== undefined && Number(token_version) !== currentVersion) {
      return response.status(401).json({ error: 'Sessão expirada após alteração de senha. Faça login novamente.' });
    }

    request.user = {
      id: sub,
      organization_id: organization_id as string,
      role: role as string,
      is_super_admin: is_super_admin as boolean,
    };

    return next();
  } catch {
    return response.status(401).json({ error: 'Token inválido (Invalid JWT Token).' });
  }
}
