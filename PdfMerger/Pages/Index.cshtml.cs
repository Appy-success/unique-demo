using iText.Kernel.Pdf;
using iText.Kernel.Utils;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
using PdfMergeUtil = iText.Kernel.Utils.PdfMerger;

namespace PdfMerger.Pages;

public class IndexModel : PageModel
{
    private readonly ILogger<IndexModel> _logger;
    private readonly IWebHostEnvironment _env;

    private static readonly string TempFolder = "merged-temp";

    public IndexModel(ILogger<IndexModel> logger, IWebHostEnvironment env)
    {
        _logger = logger;
        _env = env;
    }

    public void OnGet() { }

    public async Task<IActionResult> OnPostMergeAsync(
        List<IFormFile> pdfFiles,
        string? fileOrder)
    {
        if (pdfFiles is null || pdfFiles.Count < 2)
            return new JsonResult(new { error = "Please select at least two PDF files to merge." });

        // Reorder files according to the client-supplied order string
        if (!string.IsNullOrWhiteSpace(fileOrder))
        {
            var indices = fileOrder.Split(',', StringSplitOptions.RemoveEmptyEntries)
                .Select(s => int.TryParse(s.Trim(), out var n) ? n : -1)
                .Where(n => n >= 0 && n < pdfFiles.Count)
                .ToList();

            if (indices.Count == pdfFiles.Count)
                pdfFiles = indices.Select(i => pdfFiles[i]).ToList();
        }

        // Validate all uploads are PDFs
        foreach (var file in pdfFiles)
        {
            if (!file.ContentType.Equals("application/pdf", StringComparison.OrdinalIgnoreCase)
                && !file.FileName.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase))
            {
                return new JsonResult(new { error = $"File \"{file.FileName}\" is not a valid PDF." });
            }
        }

        try
        {
            var tempDir = Path.Combine(_env.ContentRootPath, TempFolder);
            Directory.CreateDirectory(tempDir);

            CleanOldFiles(tempDir, TimeSpan.FromHours(1));

            var outputFileName = $"merged_{Guid.NewGuid():N}.pdf";
            var outputPath = Path.Combine(tempDir, outputFileName);

            await MergePdfsAsync(pdfFiles, outputPath);

            return new JsonResult(new { file = outputFileName });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error merging PDF files.");
            return new JsonResult(new { error = "An error occurred while merging the files. Please ensure all selected files are valid PDFs." });
        }
    }

    public IActionResult OnGetDownload(string file)
    {
        if (string.IsNullOrWhiteSpace(file))
            return BadRequest();

        // Prevent path traversal: only allow simple filenames
        var safeFileName = Path.GetFileName(file);
        if (safeFileName != file || !safeFileName.StartsWith("merged_") || !safeFileName.EndsWith(".pdf"))
            return BadRequest();

        var tempDir = Path.Combine(_env.ContentRootPath, TempFolder);
        var filePath = Path.Combine(tempDir, safeFileName);

        if (!System.IO.File.Exists(filePath))
            return NotFound();

        var stream = new FileStream(filePath, FileMode.Open, FileAccess.Read);
        return File(stream, "application/pdf", "merged.pdf");
    }

    private static async Task MergePdfsAsync(List<IFormFile> files, string outputPath)
    {
        // Keep all input documents open until the output doc is closed
        var memStreams = new List<MemoryStream>();
        var inputDocs = new List<PdfDocument>();

        try
        {
            using var pdfWriter = new PdfWriter(outputPath);
            using var outputDoc = new PdfDocument(pdfWriter);
            var merger = new PdfMergeUtil(outputDoc);

            foreach (var file in files)
            {
                var ms = new MemoryStream();
                await file.CopyToAsync(ms);
                ms.Position = 0;
                memStreams.Add(ms);

                var inputDoc = new PdfDocument(new PdfReader(ms));
                inputDocs.Add(inputDoc);

                merger.Merge(inputDoc, 1, inputDoc.GetNumberOfPages());
            }
        }
        finally
        {
            foreach (var doc in inputDocs)
                try { doc.Close(); } catch { /* best-effort */ }
            foreach (var ms in memStreams)
                ms.Dispose();
        }
    }

    private static void CleanOldFiles(string directory, TimeSpan maxAge)
    {
        foreach (var file in Directory.EnumerateFiles(directory, "merged_*.pdf"))
        {
            if (System.IO.File.GetCreationTimeUtc(file) < DateTime.UtcNow - maxAge)
            {
                try { System.IO.File.Delete(file); } catch { /* best-effort */ }
            }
        }
    }
}


