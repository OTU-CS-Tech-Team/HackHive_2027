import { redirectToOwnFile } from '../../own-file';

export async function GET(request: Request) {
  return redirectToOwnFile('volunteer_resume', request);
}
