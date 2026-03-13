import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import type { Request, Response, NextFunction } from "express";

const JWT_SECRET = process.env.JWT_SECRET || "wizfood-dev-secret-change-me";

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function comparePassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function generateToken(userId: string, role: string): string {
  return jwt.sign({ userId, role }, JWT_SECRET, { expiresIn: "7d" });
}

export function verifyToken(token: string): { userId: string; role: string; iat?: number } | null {
  try {
    return jwt.verify(token, JWT_SECRET) as { userId: string; role: string; iat?: number };
  } catch {
    return null;
  }
}

export interface AuthRequest extends Request {
  userId?: string;
  userRole?: string;
}

let _getUserById: ((id: string) => Promise<{ role: string; passwordChangedAt?: Date | null; disabled?: boolean | null; disabledReason?: string | null } | undefined>) | null = null;

export function setUserLookup(fn: (id: string) => Promise<{ role: string; passwordChangedAt?: Date | null; disabled?: boolean | null; disabledReason?: string | null } | undefined>) {
  _getUserById = fn;
}

export async function authMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Token no proporcionado" });
  }

  const token = authHeader.split(" ")[1];
  const decoded = verifyToken(token);
  if (!decoded) {
    return res.status(401).json({ message: "Token inválido o expirado" });
  }

  req.userId = decoded.userId;
  req.userRole = decoded.role;

  if (_getUserById) {
    try {
      const dbUser = await _getUserById(decoded.userId);
      if (dbUser) {
        req.userRole = dbUser.role;
        if (dbUser.disabled) {
          const reason = dbUser.disabledReason ? `: ${dbUser.disabledReason}` : "";
          return res.status(403).json({ message: `Tu cuenta está deshabilitada${reason}`, code: "ACCOUNT_DISABLED" });
        }
        if (dbUser.passwordChangedAt && decoded.iat) {
          const changedAtSec = Math.floor(dbUser.passwordChangedAt.getTime() / 1000);
          if (decoded.iat < changedAtSec) {
            return res.status(401).json({ message: "Contraseña cambiada. Volvé a iniciar sesión." });
          }
        }
      }
    } catch {}
  }

  next();
}

export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!roles.includes(req.userRole!)) {
      return res.status(403).json({ message: "No tienes permisos" });
    }
    next();
  };
}
