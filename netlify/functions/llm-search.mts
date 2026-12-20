import type { Config } from '@netlify/functions';
import { handleLlmSearchRequest } from '../lib/llm-search-proxy';

export default (req: Request) => handleLlmSearchRequest(req, process.env);

export const config: Config = {
  path: '/api/llm-search',
  method: ['GET', 'POST'],
};
