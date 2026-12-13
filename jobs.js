// Resolve supported job-board URLs to public, read-only provider endpoints.
export async function loadJobPosting(input) {
  const url = URL.parse(input);
  if (url?.protocol !== 'https:' || url.username || url.password || url.port) return null;

  const [board, segment, jobId, ...rest] = url.pathname.split('/').filter(Boolean);
  if (!/^[\w-]{1,100}$/.test(board ?? '') || rest.length) return null;

  let endpoint;
  let extract;
  if (['boards.greenhouse.io', 'job-boards.greenhouse.io'].includes(url.hostname)
    && segment === 'jobs' && /^\d+$/.test(jobId ?? '')) {
    endpoint = `https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${jobId}`;
    extract = (job) => ({ title: job.title, html: job.content });
  } else if (['jobs.lever.co', 'jobs.eu.lever.co'].includes(url.hostname)
    && /^[\da-f-]{36}$/i.test(segment ?? '') && (!jobId || jobId === 'apply')) {
    const host = url.hostname === 'jobs.eu.lever.co' ? 'api.eu.lever.co' : 'api.lever.co';
    endpoint = `https://${host}/v0/postings/${board}/${segment}`;
    extract = (job) => ({
      title: job.text,
      text: job.descriptionPlain,
      sections: (job.lists ?? []).map(({ text, content }) => ({ heading: text, html: content })),
      additional: job.additionalPlain,
    });
  } else if (url.hostname === 'jobs.ashbyhq.com'
    && /^[\da-f-]{36}$/i.test(segment ?? '') && (!jobId || jobId === 'application')) {
    endpoint = `https://api.ashbyhq.com/posting-api/job-board/${board}`;
    extract = (result) => {
      const job = result.jobs.find(({ jobUrl }) => URL.parse(jobUrl)?.pathname.split('/')[2] === segment);
      return { title: job?.title, text: job?.descriptionPlain, html: job?.descriptionHtml };
    };
  }

  if (!endpoint) return null;
  try {
    const response = await fetch(endpoint, { redirect: 'error', signal: AbortSignal.timeout(6500) });
    if (!response.ok) return null;
    const posting = extract(await response.json());
    return posting.html || posting.text ? posting : null;
  } catch {
    return null;
  }
}
