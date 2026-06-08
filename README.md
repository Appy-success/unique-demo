# Project Title

PDF Merger

## Description

PDF Merger is an ASP.NET Core Razor Pages web application for combining multiple PDF files into a single document. It provides a drag-and-drop interface, lets users reorder files before merging, and generates a downloadable merged PDF using the iText 7 library.

## Table of Contents

- [Project Title](#project-title)
- [Description](#description)
- [Installation](#installation)
- [Features](#features)
- [License](#license)

## Installation

1. Install the .NET 9 SDK.
2. Clone this repository.
3. Open a terminal in the repository root.
4. Restore dependencies:

   ```bash
   dotnet restore .\PdfMerger\PdfMerger.csproj
   ```

5. Run the application:

   ```bash
   dotnet run --project .\PdfMerger\PdfMerger.csproj
   ```

6. Open the local URL shown in the terminal, such as `http://localhost:5262`.

## Features

- Merge multiple PDF files into a single output document.
- Drag and drop files into the upload area.
- Reorder selected files before merging.
- Download the merged PDF after processing.
- Supports larger uploads with a configured request size limit.

## License

No repository-level license has been added yet. If you plan to publish or share this project, add a license file and update this section accordingly.