import { ChatSDKError } from '@/lib/errors';
import { UninspectedMediaError } from '@/lib/privacy/guard';

/** Keep older clients from minting upload tokens while hosted chat is text-only. */
export async function POST() {
  return new ChatSDKError(
    'bad_request:api',
    new UninspectedMediaError().message,
  ).toResponse();
}
