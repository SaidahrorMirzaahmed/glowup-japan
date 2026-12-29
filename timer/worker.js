// Cloudflare Worker "glowup-japan-timer", cron */5 * * * *: starts the "Update site" workflow.
// Needs the secret GITHUB_TOKEN: a fine-grained key for this repository only, Actions: read and write.
const URL = 'https://api.github.com/repos/SaidahrorMirzaahmed/glowup-japan/actions/workflows/site.yml/dispatches';

export default {
  async scheduled(event, env) {
    const res = await fetch(URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'glowup-japan-timer',
      },
      body: JSON.stringify({ ref: 'main', inputs: { timer: 'true' } }),
    });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}: ${await res.text()}`);
  },
};
