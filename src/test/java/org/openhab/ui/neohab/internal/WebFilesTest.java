/*
 * Copyright (c) 2026 neohab contributors
 *
 * See the NOTICE file(s) distributed with this work for additional
 * information.
 *
 * This program and the accompanying materials are made available under the
 * terms of the Eclipse Public License 2.0 which is available at
 * http://www.eclipse.org/legal/epl-2.0
 *
 * SPDX-License-Identifier: EPL-2.0
 */
package org.openhab.ui.neohab.internal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.junit.jupiter.api.Test;

/**
 * Which bundle entry a request is answered from on openHAB 5.3, and when it may be answered 304.
 *
 * @author Jon Sands - Initial contribution
 */
@NonNullByDefault
public class WebFilesTest {

    @Test
    public void filesUnderTheAppMapToTheirEntry() {
        assertEquals("web/index.html", WebFiles.entryFor("/neohab/index.html"));
        assertEquals("web/assets/index-lAJvXRJQ.js", WebFiles.entryFor("/neohab/assets/index-lAJvXRJQ.js"));
        assertEquals("web/icons/mdi/sofa.svg", WebFiles.entryFor("/neohab/icons/mdi/sofa.svg"));
        assertEquals("web/fonts/dseg7.woff2", WebFiles.entryFor("/neohab/fonts/dseg7.woff2"));
    }

    @Test
    public void theAppsOwnFolderIsItsIndexButOtherFoldersAreNot() {
        assertEquals("web/index.html", WebFiles.entryFor("/neohab/"));
        assertNull(WebFiles.entryFor("/neohab"));
        assertNull(WebFiles.entryFor("/neohab/docs/"));
        assertNull(WebFiles.entryFor("/neohab/icons/mdi/"));
    }

    @Test
    public void nothingOutsideTheAppIsServed() {
        assertNull(WebFiles.entryFor("/habpanel/index.html"));
        assertNull(WebFiles.entryFor("/neohabx/index.html"));
        assertNull(WebFiles.entryFor(""));
        assertNull(WebFiles.entryFor("/"));
    }

    @Test
    public void aPathThatCouldLeaveTheWebFolderIsRefused() {
        assertNull(WebFiles.entryFor("/neohab/../OSGI-INF/org.openhab.ui.neohab.internal.NeohabTile.xml"));
        assertNull(WebFiles.entryFor("/neohab/icons/../../META-INF/MANIFEST.MF"));
        assertNull(WebFiles.entryFor("/neohab/.."));
        assertNull(WebFiles.entryFor("/neohab/./index.html"));
        assertNull(WebFiles.entryFor("/neohab//index.html"));
        assertNull(WebFiles.entryFor("/neohab/icons\\..\\index.html"));
        assertNull(WebFiles.entryFor("/neohab/index.html\u0000"));
        assertNull(WebFiles.entryFor("/neohab/index\nhtml"));
    }

    @Test
    public void dotsInsideANameAreFine() {
        assertEquals("web/docs/getting-started.html", WebFiles.entryFor("/neohab/docs/getting-started.html"));
        assertEquals("web/a..b.svg", WebFiles.entryFor("/neohab/a..b.svg"));
    }

    @Test
    public void aConditionalGetIsAnswered304OnlyWhenNothingChangedAndNoEtagIsAsked() {
        long started = 1_795_000_000_000L;
        assertTrue(WebFiles.notModified(null, started, started));
        assertTrue(WebFiles.notModified(null, started + 5_000, started));
        // an HTTP date holds whole seconds
        assertTrue(WebFiles.notModified(null, started + 999, started));
        assertFalse(WebFiles.notModified(null, started, started + 1_000));
        assertFalse(WebFiles.notModified(null, started - 1_000, started));
        assertFalse(WebFiles.notModified(null, -1, started));
        assertFalse(WebFiles.notModified("W/\"x\"", started, started));
    }
}
