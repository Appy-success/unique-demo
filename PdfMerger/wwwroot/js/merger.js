/**
 * PDF Merger — client-side interactions
 * Uses fetch + FormData so files are always sent reliably (no DOM tricks).
 */
(function () {
    'use strict';

    // ---- State ----
    let files = []; // Array of { file: File, id: number }
    let idCounter = 0;
    let dragSrcId = null;

    // ---- DOM refs ----
    const uploadZone      = document.getElementById('uploadZone');
    const fileInput       = document.getElementById('fileInput');
    const fileListSection = document.getElementById('fileListSection');
    const fileList        = document.getElementById('fileList');
    const fileCount       = document.getElementById('fileCount');
    const actionBar       = document.getElementById('actionBar');
    const clearBtn        = document.getElementById('clearBtn');
    const mergeForm       = document.getElementById('mergeForm');
    const progressSection = document.getElementById('progressSection');
    const resultSection   = document.getElementById('resultSection');

    // ---- Upload zone: click (but not on a child button) ----
    uploadZone.addEventListener('click', e => {
        if (!e.target.closest('label')) fileInput.click();
    });

    // ---- Upload zone: drag events ----
    ['dragenter', 'dragover'].forEach(evt =>
        uploadZone.addEventListener(evt, e => {
            e.preventDefault();
            uploadZone.classList.add('drag-over');
        })
    );

    ['dragleave', 'drop'].forEach(evt =>
        uploadZone.addEventListener(evt, e => {
            e.preventDefault();
            uploadZone.classList.remove('drag-over');
        })
    );

    uploadZone.addEventListener('drop', e => {
        const dropped = Array.from(e.dataTransfer.files).filter(isPdf);
        addFiles(dropped);
    });

    // ---- File input change ----
    fileInput.addEventListener('change', () => {
        addFiles(Array.from(fileInput.files));
        fileInput.value = '';
    });

    // ---- Clear button ----
    clearBtn.addEventListener('click', () => {
        files = [];
        clearResult();
        renderList();
    });

    // ---- Form submit → fetch ----
    mergeForm.addEventListener('submit', async e => {
        e.preventDefault();

        if (files.length < 2) {
            showError('Please add at least 2 PDF files.');
            return;
        }

        clearResult();
        actionBar.style.display = 'none';
        progressSection.classList.remove('d-none');

        // Build FormData manually — files in user-defined order
        const fd = new FormData();
        files.forEach(({ file }, i) => {
            fd.append('pdfFiles', file, file.name);
        });
        fd.append('fileOrder', files.map((_, i) => i).join(','));

        // Include antiforgery token (injected by Razor form tag-helper)
        const token = mergeForm.querySelector('input[name="__RequestVerificationToken"]');
        if (token) fd.append('__RequestVerificationToken', token.value);

        try {
            const resp = await fetch(mergeForm.action, { method: 'POST', body: fd });

            if (!resp.ok) {
                throw new Error(`Server returned ${resp.status}`);
            }

            const json = await resp.json();

            progressSection.classList.add('d-none');

            if (json.error) {
                showError(json.error);
                actionBar.style.display = 'flex';
            } else {
                showSuccess(json.file);
            }
        } catch (err) {
            progressSection.classList.add('d-none');
            showError('Failed to merge PDFs. Please try again. (' + err.message + ')');
            actionBar.style.display = 'flex';
        }
    });

    // ---- Helpers ----

    function isPdf(f) {
        return f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
    }

    function addFiles(newFiles) {
        newFiles.forEach(f => {
            if (isPdf(f)) files.push({ file: f, id: ++idCounter });
        });
        renderList();
    }

    function renderList() {
        fileList.innerHTML = '';

        if (files.length === 0) {
            fileListSection.classList.add('d-none');
            actionBar.style.display = 'none';
            return;
        }

        fileListSection.classList.remove('d-none');
        actionBar.style.display = 'flex';
        fileCount.textContent = files.length;

        files.forEach(({ file, id }) => {
            const li = document.createElement('li');
            li.className = 'file-item';
            li.draggable = true;
            li.dataset.id = id;

            li.innerHTML = `
                <span class="drag-handle"><i class="fas fa-grip-vertical"></i></span>
                <span class="file-pdf-icon"><i class="fas fa-file-pdf"></i></span>
                <div class="file-info">
                    <div class="file-name" title="${escHtml(file.name)}">${escHtml(file.name)}</div>
                    <div class="file-size">${fmtSize(file.size)}</div>
                </div>
                <button type="button" class="btn-remove-file" title="Remove">
                    <i class="fas fa-times"></i>
                </button>`;

            li.querySelector('.btn-remove-file').addEventListener('click', () => {
                files = files.filter(f => f.id !== id);
                renderList();
            });

            li.addEventListener('dragstart', onDragStart);
            li.addEventListener('dragover',  onDragOver);
            li.addEventListener('dragleave', onDragLeave);
            li.addEventListener('drop',      onDrop);
            li.addEventListener('dragend',   onDragEnd);

            fileList.appendChild(li);
        });
    }

    // ---- Drag-to-reorder ----
    function onDragStart(e) {
        dragSrcId = parseInt(this.dataset.id, 10);
        this.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(dragSrcId));
    }

    function onDragOver(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (parseInt(this.dataset.id, 10) !== dragSrcId)
            this.classList.add('drag-target');
    }

    function onDragLeave() { this.classList.remove('drag-target'); }

    function onDrop(e) {
        e.stopPropagation();
        e.preventDefault();
        this.classList.remove('drag-target');

        const targetId = parseInt(this.dataset.id, 10);
        if (targetId === dragSrcId) return;

        const srcIdx = files.findIndex(f => f.id === dragSrcId);
        const tgtIdx = files.findIndex(f => f.id === targetId);
        if (srcIdx < 0 || tgtIdx < 0) return;

        const [moved] = files.splice(srcIdx, 1);
        files.splice(tgtIdx, 0, moved);
        renderList();
    }

    function onDragEnd() {
        document.querySelectorAll('.file-item').forEach(el =>
            el.classList.remove('dragging', 'drag-target')
        );
        dragSrcId = null;
    }

    // ---- Result banners ----
    function clearResult() {
        resultSection.className = 'd-none';
        resultSection.innerHTML = '';
    }

    function showError(msg) {
        resultSection.className = 'alert-custom alert-danger-custom';
        resultSection.innerHTML = `<i class="fas fa-exclamation-circle me-2"></i>${escHtml(msg)}`;
        resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function showSuccess(fileName) {
        const downloadUrl = `/?handler=Download&file=${encodeURIComponent(fileName)}`;
        resultSection.className = 'alert-custom alert-success-custom';
        resultSection.innerHTML = `
            <i class="fas fa-check-circle me-2"></i>
            Your merged PDF is ready!
            <a href="${downloadUrl}" class="download-btn" download="merged.pdf">
                <i class="fas fa-download me-1"></i> Download Merged PDF
            </a>`;
        resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    // ---- Utility ----
    function fmtSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    }

    function escHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
}());
