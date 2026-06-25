/* =============================================
   OpenAssets — Host Script (ExtendScript)
   Runs inside After Effects / Premiere Pro
   ============================================= */

/**
 * Import an asset into the project, organized by type
 * @param {string} filePath - Absolute path to the file
 * @param {string} assetType - "image" | "video" | "audio"
 * @returns {string} "Success" or error message
 */
function importAsset(filePath, assetType) {
    try {
        var fileToImport = new File(filePath);
        if (!fileToImport.exists) {
            return "Error: File does not exist at " + filePath;
        }

        // Create or find the OpenAssets folder structure
        var rootFolder = getOrCreateFolder(app.project.rootFolder, "OpenAssets");
        
        var subFolderName = "Other";
        if (assetType === "image") subFolderName = "Photos";
        else if (assetType === "video") subFolderName = "Videos";
        else if (assetType === "audio") subFolderName = "Audio";
        
        var targetFolder = getOrCreateFolder(rootFolder, subFolderName);

        // Import the file
        var importOptions = new ImportOptions(fileToImport);
        var importedItem = app.project.importFile(importOptions);

        // Move to the organized folder
        importedItem.parentFolder = targetFolder;

        // Optionally add to active comp
        var activeComp = app.project.activeItem;
        if (activeComp && activeComp instanceof CompItem) {
            activeComp.layers.add(importedItem);
        }

        return "Success";
    } catch (e) {
        return "Error: " + e.toString();
    }
}

/**
 * Get or create a folder in the project panel
 * @param {FolderItem} parentFolder - Parent folder
 * @param {string} folderName - Name of the folder to find or create
 * @returns {FolderItem} The folder
 */
function getOrCreateFolder(parentFolder, folderName) {
    // Search for existing folder
    for (var i = 1; i <= parentFolder.numItems; i++) {
        var item = parentFolder.item(i);
        if (item instanceof FolderItem && item.name === folderName) {
            return item;
        }
    }
    // Create new folder
    var newFolder = parentFolder.items.addFolder(folderName);
    return newFolder;
}

/**
 * Import file directly (legacy function for backward compatibility)
 */
function importFileIntoAE(filePath) {
    return importAsset(filePath, "image");
}

/**
 * Get basic project info
 * @returns {string} JSON string with project info
 */
function getProjectInfo() {
    try {
        var info = {
            name: app.project.file ? app.project.file.name : "Untitled",
            numItems: app.project.numItems,
            activeComp: null
        };

        var activeComp = app.project.activeItem;
        if (activeComp && activeComp instanceof CompItem) {
            info.activeComp = {
                name: activeComp.name,
                width: activeComp.width,
                height: activeComp.height,
                duration: activeComp.duration,
                frameRate: activeComp.frameRate,
                numLayers: activeComp.numLayers
            };
        }

        // Use a manual JSON stringify since ExtendScript doesn't have JSON
        var result = '{"name":"' + info.name + '","numItems":' + info.numItems;
        if (info.activeComp) {
            result += ',"activeComp":{"name":"' + info.activeComp.name + '"';
            result += ',"width":' + info.activeComp.width;
            result += ',"height":' + info.activeComp.height;
            result += ',"duration":' + info.activeComp.duration;
            result += ',"frameRate":' + info.activeComp.frameRate;
            result += ',"numLayers":' + info.activeComp.numLayers + '}';
        } else {
            result += ',"activeComp":null';
        }
        result += '}';
        return result;
    } catch (e) {
        return '{"error":"' + e.toString() + '"}';
    }
}
