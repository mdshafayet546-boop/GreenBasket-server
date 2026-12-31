import "express";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        name: string;
        email: string;
        emailVerified: boolean;
        image?: string | null;
        role: "admin" | "store_manager" | "customer";
        phone?: string | null;
        address?: string | null;
        isActive?: boolean;
        storeId?: string | null;
        createdAt: Date;
        updatedAt: Date;
        [key: string]: unknown;
      };
      session?: {
        id: string;
        userId: string;
        expiresAt: Date;
        token: string;
        [key: string]: unknown;
      };
    }
  }
}

export {};
