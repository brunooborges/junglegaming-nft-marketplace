import { createFileRoute } from '@tanstack/react-router'

// Conteúdo, título e guard ficam no layout `_auth`: a rota só declara o caminho.
export const Route = createFileRoute('/_auth/register')({})
