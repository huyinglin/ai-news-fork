/**
 * Test YouTube API for Lex Fridman channel
 */

const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;
const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';
const LEX_FRIDMAN_CHANNEL_ID = 'UCSHZKyawb77ixDdsGog4iWA';

async function main() {
  if (!YOUTUBE_API_KEY) {
    console.error('YOUTUBE_API_KEY is not set');
    process.exit(1);
  }

  console.log('Testing YouTube API for Lex Fridman channel...');
  console.log('Channel ID:', LEX_FRIDMAN_CHANNEL_ID);
  console.log('API Key:', YOUTUBE_API_KEY.substring(0, 10) + '...');

  // Test search API
  const searchUrl = new URL(`${YOUTUBE_API_BASE}/search`);
  searchUrl.searchParams.set('key', YOUTUBE_API_KEY);
  searchUrl.searchParams.set('channelId', LEX_FRIDMAN_CHANNEL_ID);
  searchUrl.searchParams.set('part', 'snippet');
  searchUrl.searchParams.set('type', 'video');
  searchUrl.searchParams.set('order', 'date');
  searchUrl.searchParams.set('maxResults', '5');

  console.log('\nSearch URL:', searchUrl.toString().replace(YOUTUBE_API_KEY, 'API_KEY'));

  try {
    const response = await fetch(searchUrl.toString());
    const data = await response.json();

    if (!response.ok) {
      console.error('API Error:', JSON.stringify(data, null, 2));
      return;
    }

    console.log('\nAPI Response:');
    console.log('Total Results:', data.pageInfo?.totalResults);
    console.log('Items returned:', data.items?.length || 0);

    if (data.items && data.items.length > 0) {
      console.log('\nFirst video:');
      const first = data.items[0];
      console.log('  Title:', first.snippet?.title);
      console.log('  Published:', first.snippet?.publishedAt);
      console.log('  Video ID:', first.id?.videoId);
    }
  } catch (error) {
    console.error('Fetch error:', error);
  }
}

main();
