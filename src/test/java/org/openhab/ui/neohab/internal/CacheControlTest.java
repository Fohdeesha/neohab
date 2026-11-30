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
import static org.junit.jupiter.api.Assertions.assertNull;

import org.eclipse.jdt.annotation.NonNullByDefault;
import org.junit.jupiter.api.Test;

/**
 * Which parts of the app a browser may keep.
 *
 * @author Jon Sands - Initial contribution
 */
@NonNullByDefault
public class CacheControlTest {

    @Test
    public void entryPointsAreRevalidated() {
        assertEquals("no-cache", CacheControl.forUri("/neohab/"));
        assertEquals("no-cache", CacheControl.forUri("/neohab/index.html"));
        assertEquals("no-cache", CacheControl.forUri("/neohab/manifest.json"));
        assertEquals("no-cache", CacheControl.forUri("/neohab/sw.js"));
        assertEquals("no-cache", CacheControl.forUri("/neohab/registerSW.js"));
    }

    @Test
    public void aQueryStringDoesNotHideTheEntryPoint() {
        assertEquals("no-cache", CacheControl.forUri("/neohab/index.html?kiosk=on"));
        assertEquals("no-cache", CacheControl.forUri("/neohab/?theme=none"));
    }

    @Test
    public void hashedAssetsAreImmutable() {
        String expected = "public, max-age=31536000, immutable";
        assertEquals(expected, CacheControl.forUri("/neohab/assets/index-BX5frEMR.js"));
        assertEquals(expected, CacheControl.forUri("/neohab/assets/index-abc123.css"));
        assertEquals(expected, CacheControl.forUri("/openhab/neohab/assets/plot-xyz.js"));
    }

    @Test
    public void everythingElseKeepsWhateverTheServerSaid() {
        assertNull(CacheControl.forUri("/neohab/icons/mdi/sofa.svg"));
        assertNull(CacheControl.forUri("/neohab/fonts/poppins-400.woff2"));
        assertNull(CacheControl.forUri("/neohab/docs/theming.html"));
        assertNull(CacheControl.forUri("/neohab/tile.png"));
    }
}
