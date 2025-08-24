(function () {
	const form = document.getElementById('contact-form');
	const statusEl = document.getElementById('form-status');
	const yearEl = document.getElementById('year');
	if (yearEl) yearEl.textContent = new Date().getFullYear();

	function setStatus(text, type) {
		statusEl.textContent = text;
		statusEl.style.color = type === 'error' ? '#ff8f8f' : '#7ef0c0';
	}

	if (form) {
		form.addEventListener('submit', async (e) => {
			e.preventDefault();
			setStatus('Submitting...', '');
			const data = Object.fromEntries(new FormData(form).entries());
			try {
				const res = await fetch('/api/contact', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(data)
				});
				const json = await res.json();
				if (!res.ok) throw new Error(json.error || 'Submission failed');
				form.reset();
				setStatus(json.message || 'Submitted successfully!', 'success');
			} catch (err) {
				setStatus(err.message || 'Something went wrong', 'error');
			}
		});
	}
})();