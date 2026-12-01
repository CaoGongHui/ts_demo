import { z } from 'zod';

export const createUserSchema = z.object({
    name: z.string().trim().min(1, 'name 不能为空').max(50),
    email: z.string().trim().pipe(z.email('email 格式无效')),
    role: z.enum(['member', 'admin']).default('member'),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;