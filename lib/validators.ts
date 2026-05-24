import { z } from 'zod'

export const RegisterSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  email: z.string().email('Invalid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})

export const LoginSchema = z.object({
  email: z.string().email('Invalid email'),
  password: z.string().min(1, 'Password is required'),
})

export const ArticleCreateSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200),
  content: z.string().min(1, 'Content is required'),
  tagIds: z.array(z.string()).optional().default([]),
})

export const ArticleUpdateSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  content: z.string().min(1).optional(),
  tagIds: z.array(z.string()).optional(),
})

export const TagCreateSchema = z.object({
  name: z.string().min(1, 'Name is required').max(50),
})

export const TagUpdateSchema = z.object({
  name: z.string().min(1).max(50),
})

export const RoleUpdateSchema = z.object({
  role: z.enum(['viewer', 'editor', 'admin']),
})
