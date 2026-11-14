import { HttpErrorResponse } from '@angular/common/http';

/** Erro da API (application/problem+json) pronto para a tela. */
export interface ApiProblem {
  title: string;
  detail: string;
  /** "engine.powerCv" → mensagem. */
  fields: Record<string, string>;
}

export function toProblem(e: unknown): ApiProblem {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 0) return { title: 'Sem conexão', detail: 'Não deu para falar com o servidor.', fields: {} };
    if (e.status === 401) return { title: 'Sessão expirada', detail: 'Entre de novo.', fields: {} };
    if (e.status === 403) return { title: 'Sem permissão', detail: 'Sua conta não pode fazer isso.', fields: {} };
    const body = e.error ?? {};
    const fields: Record<string, string> = {};
    for (const err of body.errors ?? []) fields[err.field] = err.message;
    return { title: body.title ?? 'Erro', detail: body.detail ?? 'Não deu para salvar.', fields };
  }
  return { title: 'Erro', detail: 'Não deu para falar com o servidor.', fields: {} };
}
